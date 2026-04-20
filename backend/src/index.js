import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import rateLimit from 'express-rate-limit';

import { config } from './lib/config.js';
import { logger } from './lib/logger.js';
import { requestId, requestLogger, errorHandler } from './lib/middleware.js';
import { analyze } from './services/reasoning.js';
import { personalizeSuggestion, generateSummary } from './services/gemini.js';
import { logSession } from './services/firestore.js';

// Rules where a task-specific rewrite actually helps — "steady" / "moderate"
// are already natural and don't need a Gemini call.
const PERSONALIZABLE_RULES = new Set([
  'drowsy', 'head_turned', 'stepped_away', 'yawning', 'tab_churn',
  'gaze_drift', 'eye_fatigue', 'long_session', 'mental_wander',
]);

// Tiny LRU-ish cache so the same (task, rule) pair doesn't hit Gemini
// repeatedly during a session. Keeps the API bill predictable.
const CACHE_TTL_MS = 90_000;
const CACHE_MAX = 500;
const personalizationCache = new Map();

function getCachedPersonalization(task, ruleId) {
  const key = `${task}|${ruleId}`;
  const entry = personalizationCache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.ts > CACHE_TTL_MS) {
    personalizationCache.delete(key);
    return null;
  }
  return entry.suggestion;
}

function setCachedPersonalization(task, ruleId, suggestion) {
  const key = `${task}|${ruleId}`;
  if (personalizationCache.size >= CACHE_MAX) {
    const oldest = personalizationCache.keys().next().value;
    personalizationCache.delete(oldest);
  }
  personalizationCache.set(key, { suggestion, ts: Date.now() });
}

const app = express();

app.disable('x-powered-by');
app.set('trust proxy', true);

app.use(helmet({ contentSecurityPolicy: false }));
app.use(compression());
app.use(
  cors({
    origin: (origin, cb) => {
      const allowed = config.corsOrigins;
      if (!origin || allowed.includes('*') || allowed.includes(origin)) return cb(null, true);
      return cb(new Error('Origin not allowed'));
    },
    methods: ['GET', 'POST', 'OPTIONS'],
    credentials: false,
    maxAge: 600,
  }),
);
app.use(express.json({ limit: '32kb' }));
app.use(requestId);
app.use(requestLogger);

const limiter = rateLimit({
  windowMs: config.rateLimit.windowMs,
  max: config.rateLimit.max,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests. Slow down.' },
});
app.use('/analyze', limiter);
app.use('/summary', limiter);

app.get('/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'focus-guardian',
    version: config.version,
    uptime: Math.round(process.uptime()),
    features: {
      gemini: config.gemini.enabled,
      firestore: config.firebase.enabled,
    },
    ts: new Date().toISOString(),
  });
});

app.post('/analyze', async (req, res, next) => {
  try {
    const body = req.body ?? {};
    const { focusScore, sessionTime, task } = body;
    if (typeof focusScore !== 'number' || typeof sessionTime !== 'number') {
      return res.status(400).json({ error: 'focusScore and sessionTime are required numbers' });
    }

    const input = {
      focusScore: clamp(focusScore, 0, 100),
      facePresent: Boolean(body.facePresent),
      lookingAwayCount: safeInt(body.lookingAwayCount),
      sessionTime: Math.max(0, sessionTime),
      blinkRate: safeInt(body.blinkRate),
      tabSwitches: safeInt(body.tabSwitches),
      yawns: safeInt(body.yawns),
      drowsyCount: safeInt(body.drowsyCount),
      headTurnedRatio: clamp(Number(body.headTurnedRatio) || 0, 0, 1),
    };

    const base = analyze(input);

    let suggestion = base.suggestion;
    let personalized = false;
    let fromCache = false;

    const trimmedTask = typeof task === 'string' ? task.trim() : '';
    const shouldPersonalize =
      config.gemini.enabled &&
      trimmedTask.length >= 3 &&
      PERSONALIZABLE_RULES.has(base.ruleId);

    if (shouldPersonalize) {
      const cached = getCachedPersonalization(trimmedTask, base.ruleId);
      if (cached) {
        suggestion = cached;
        personalized = true;
        fromCache = true;
      } else {
        const override = await personalizeSuggestion({
          task: trimmedTask,
          ruleId: base.ruleId,
          reason: base.reason,
          baseSuggestion: base.suggestion,
          signals: input,
        });
        if (override) {
          suggestion = override;
          personalized = true;
          setCachedPersonalization(trimmedTask, base.ruleId, override);
        }
      }
    }

    const result = { ...base, suggestion, personalized, fromCache };

    logSession({ requestId: req.id, input, result }).catch((err) => {
      logger.warn('firestore_log_failed', { requestId: req.id, message: err.message });
    });

    res.json(result);
  } catch (err) {
    next(err);
  }
});

app.post('/summary', async (req, res, next) => {
  try {
    const { task, metrics, timeline } = req.body ?? {};
    if (!metrics || typeof metrics !== 'object') {
      return res.status(400).json({ error: 'metrics object is required' });
    }

    const safeMetrics = {
      sessionTime: Math.max(0, Number(metrics.sessionTime) || 0),
      avgScore: clamp(Number(metrics.avgScore) || 0, 0, 100),
      peakScore: clamp(Number(metrics.peakScore) || 0, 0, 100),
      awayMinutes: Math.max(0, Number(metrics.awayMinutes) || 0),
      lookingAwayCount: safeInt(metrics.lookingAwayCount),
      tabSwitches: safeInt(metrics.tabSwitches),
      yawns: safeInt(metrics.yawns),
      drowsyCount: safeInt(metrics.drowsyCount),
    };

    let payload = null;
    if (config.gemini.enabled) {
      payload = await generateSummary({ task, metrics: safeMetrics, timeline });
    }

    if (!payload) payload = ruleBasedSummary(safeMetrics, task);

    res.json({ summary: payload, source: payload.__source ?? 'gemini' });
  } catch (err) {
    next(err);
  }
});

app.use((_req, res) => res.status(404).json({ error: 'Not found' }));
app.use(errorHandler);

const server = app.listen(config.port, () => {
  logger.info('server_started', {
    port: config.port,
    env: config.nodeEnv,
    gemini: config.gemini.enabled,
    firestore: config.firebase.enabled,
  });
});

function shutdown(signal) {
  logger.info('shutdown_signal', { signal });
  server.close(() => {
    logger.info('server_closed');
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

process.on('unhandledRejection', (reason) => {
  logger.error('unhandled_rejection', { reason: String(reason) });
});

function clamp(n, min, max) {
  return Math.max(min, Math.min(max, Number(n) || 0));
}

function safeInt(v) {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0;
}

function ruleBasedSummary(m, task) {
  const headline =
    m.avgScore >= 75 ? 'Strong focus session.' :
    m.avgScore >= 50 ? 'Solid but interrupted session.' :
    'Rough session — worth diagnosing.';

  const what_worked =
    m.peakScore >= 80
      ? `You hit a peak focus score of ${m.peakScore}/100 — you're capable of deep work today.`
      : `Average focus held at ${m.avgScore}/100 despite ${m.lookingAwayCount} drift moments.`;

  const what_broke_focus =
    m.tabSwitches >= 5 ? 'Frequent tab switching fragmented your attention.' :
    m.awayMinutes >= 2 ? 'Long absences from the desk broke momentum.' :
    m.lookingAwayCount >= 10 ? 'Your gaze drifted often — the task may be unclear.' :
    m.yawns >= 2 ? 'Physical fatigue showed up through repeated yawning.' :
    'Minor interruptions rather than one big blocker.';

  const next_action = task
    ? `Next session: define the smallest shippable step of "${String(task).slice(0, 60)}" and do only that.`
    : 'Next session: write down your one sentence goal before starting.';

  return { headline, what_worked, what_broke_focus, next_action, __source: 'rules' };
}
