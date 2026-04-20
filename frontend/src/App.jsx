import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import WebcamMonitor from './components/WebcamMonitor.jsx';
import PomodoroTimer from './components/PomodoroTimer.jsx';
import TrendChart from './components/TrendChart.jsx';
import SessionSummary from './components/SessionSummary.jsx';
import HistoryPanel from './components/HistoryPanel.jsx';
import Logo from './components/Logo.jsx';
import Icon from './components/Icon.jsx';
import { useFaceDetection } from './hooks/useFaceDetection.js';
import { useFocusScore } from './hooks/useFocusScore.js';
import { useNotifications } from './hooks/useNotifications.js';
import { useSessionHistory } from './hooks/useSessionHistory.js';
import { fetchInsight, fetchSummary, checkHealth } from './lib/api.js';

const INSIGHT_INTERVAL_MS = 15_000;

export default function App() {
  const videoRef = useRef(null);
  const [running, setRunning] = useState(false);
  const [task, setTask] = useState('');
  const [focusMode, setFocusMode] = useState(false);
  const [sessionStart, setSessionStart] = useState(null);
  const [nowTs, setNowTs] = useState(Date.now());
  const [insight, setInsight] = useState(null);
  const [apiError, setApiError] = useState(null);
  const [health, setHealth] = useState(null);

  const [summary, setSummary] = useState(null);
  const [summarySource, setSummarySource] = useState(null);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [summaryError, setSummaryError] = useState(null);
  const [lastMetrics, setLastMetrics] = useState(null);
  const [lastTimeline, setLastTimeline] = useState([]);

  const detection = useFaceDetection(videoRef, running);
  const { score, lookingAwayCount, tabSwitches, scoreHistory, resetCounters } = useFocusScore(detection);
  const { permission, request: requestNotify, notify } = useNotifications();
  const { sessions, append: appendSession, clear: clearSessions } = useSessionHistory();

  useEffect(() => {
    checkHealth().then(setHealth).catch(() => setHealth(null));
  }, []);

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setNowTs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [running]);

  const sessionTime = sessionStart ? Math.floor((nowTs - sessionStart) / 1000) : 0;

  const start = useCallback(() => {
    resetCounters();
    setInsight(null);
    setApiError(null);
    setSummary(null);
    setSummaryOpen(false);
    setSessionStart(Date.now());
    setRunning(true);
    if (permission === 'default') requestNotify();
  }, [resetCounters, permission, requestNotify]);

  const computeMetrics = useCallback(() => {
    const scores = scoreHistory.map((p) => p.s);
    const avg = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : score;
    const peak = scores.length ? Math.max(...scores) : score;
    const awaySeconds = detection.facePresent ? 0 : Math.max(0, sessionTime - 3);
    return {
      sessionTime,
      avgScore: avg,
      peakScore: peak,
      awayMinutes: Math.round(awaySeconds / 60),
      lookingAwayCount,
      tabSwitches,
      yawns: detection.yawns,
      drowsyCount: detection.drowsyCount,
    };
  }, [scoreHistory, score, sessionTime, detection, lookingAwayCount, tabSwitches]);

  const stop = useCallback(async () => {
    const metrics = computeMetrics();
    const timeline = scoreHistory;
    const startedAt = sessionStart ?? Date.now();

    setRunning(false);
    setFocusMode(false);
    setSessionStart(null);

    if (metrics.sessionTime >= 20) {
      setLastMetrics(metrics);
      setLastTimeline(timeline);
      setSummaryOpen(true);
      setSummaryLoading(true);
      setSummaryError(null);
      try {
        const res = await fetchSummary({ task, metrics, timeline });
        setSummary(res.summary);
        setSummarySource(res.source);
      } catch (err) {
        setSummaryError(err?.message || 'Could not generate summary.');
      } finally {
        setSummaryLoading(false);
      }

      appendSession({ startedAt, task, ...metrics });
    }
  }, [computeMetrics, scoreHistory, sessionStart, task, appendSession]);

  useEffect(() => {
    if (!running) return;

    let cancelled = false;
    const ask = async () => {
      try {
        const result = await fetchInsight({
          task,
          focusScore: score,
          facePresent: detection.facePresent,
          lookingAwayCount,
          sessionTime,
          blinkRate: detection.blinkRate,
          tabSwitches,
          yawns: detection.yawns,
          drowsyCount: detection.drowsyCount,
          headTurnedRatio: detection.headTurnedRatio,
        });
        if (!cancelled) {
          setInsight(result);
          setApiError(null);

          if (['drowsy', 'stepped_away', 'head_turned', 'long_session'].includes(result.ruleId)) {
            notify('Focal', `${result.reason} ${result.suggestion}`);
          }
        }
      } catch (err) {
        if (!cancelled) setApiError(err?.message ?? 'Unable to reach backend');
      }
    };

    ask();
    const id = setInterval(ask, INSIGHT_INTERVAL_MS);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running, sessionTime]);

  const handlePhaseChange = useCallback(
    (next) => {
      notify(
        'Focal · Pomodoro',
        next === 'break' ? 'Time for a 5-minute break — stand up and stretch.' : 'Break over — back to focused work for 25 minutes.',
        { force: true },
      );
    },
    [notify],
  );

  const statusBadge = useMemo(() => {
    if (!running) return { label: 'Idle', tone: 'muted' };
    if (!detection.ready) return { label: 'Loading model…', tone: 'warn' };
    if (detection.error) return { label: 'Model error', tone: 'bad' };
    if (!detection.facePresent) return { label: 'No face detected', tone: 'warn' };
    if (detection.headTurned) return { label: 'Head turned away', tone: 'warn' };
    if (detection.lookingAway) return { label: 'Looking away', tone: 'warn' };
    return { label: 'Attention on screen', tone: 'good' };
  }, [running, detection]);

  return (
    <div className={`app ${focusMode ? 'focus-mode' : ''}`}>
      <a href="#main" className="skip-link">Skip to main content</a>

      <header className="site-header">
        <div className="brand">
          <Logo className="brand-glyph-svg" />
          <div>
            <h1>Focal</h1>
            <p className="tagline">Attention, illuminated — your focus coach for every talk.</p>
          </div>
        </div>
        <div className="header-right">
          {health && (
            <span className={`badge ${health.features.gemini ? 'badge-accent' : 'badge-muted'} badge-live`} title={`v${health.version}`}>
              {health.features.gemini ? 'Gemini on' : 'rules only'}
            </span>
          )}
          <p className="privacy" role="note"><Icon name="shield" size={12} /> 100% on-device · no video stored</p>
        </div>
      </header>

      <section className="task-bar" aria-label="Current task">
        <label htmlFor="task">What are you working on right now?</label>
        <input
          id="task"
          type="text"
          value={task}
          onChange={(e) => setTask(e.target.value)}
          placeholder="e.g., The 'Scaling Gemini' keynote · My hackathon MVP"
          autoComplete="off"
        />
      </section>

      <section className="controls" aria-label="Session controls">
        {!running ? (
          <button type="button" onClick={start} className="primary">Start Session</button>
        ) : (
          <>
            <button type="button" onClick={stop}>End Session</button>
            <button
              type="button"
              onClick={() => setFocusMode((v) => !v)}
              aria-pressed={focusMode}
              disabled={!task}
              title={!task ? 'Enter a task first' : ''}
            >
              {focusMode ? 'Exit Focus Mode' : 'Enter Focus Mode'}
            </button>
          </>
        )}
        <span className={`badge badge-${statusBadge.tone} ${running ? 'badge-live' : ''}`} aria-live="polite">{statusBadge.label}</span>
        {permission === 'default' && running && (
          <button type="button" onClick={requestNotify} className="ghost" title="Allow desktop alerts">
            Enable alerts
          </button>
        )}
      </section>

      <main id="main">
        {running ? (
          <div className="dashboard">
            <aside className="panel webcam-wrap">
              <h2 className="panel-title">Live signals</h2>
              <WebcamMonitor videoRef={videoRef} enabled={running} />
              <div className="signals" aria-label="Detected attention signals">
                <SignalTile icon="face"       label="Face"         value={detection.facePresent ? 'visible' : 'missing'} state={detection.facePresent ? 'good' : 'bad'} />
                <SignalTile icon="eye"        label="Gaze"         value={detection.lookingAway ? 'away' : 'on screen'} state={detection.lookingAway ? 'warn' : 'good'} />
                <SignalTile icon="compass"    label="Head pose"    value={detection.headTurned ? `${detection.yaw}°` : 'centered'} state={detection.headTurned ? 'warn' : 'good'} />
                <SignalTile icon="eye-closed" label="Blinks/min"   value={detection.blinkRate} state={detection.blinkRate > 25 ? 'warn' : 'good'} />
                <SignalTile icon="mouth"      label="Yawns"        value={detection.yawns} state={detection.yawns > 1 ? 'warn' : 'good'} />
                <SignalTile icon="moon"       label="Drowsy"       value={detection.drowsyCount} state={detection.drowsyCount > 0 ? 'bad' : 'good'} />
                <SignalTile icon="arrows-lr"  label="Look-aways"   value={lookingAwayCount} state={lookingAwayCount >= 6 ? 'warn' : 'good'} />
                <SignalTile icon="layers"     label="Tab switches" value={tabSwitches} state={tabSwitches >= 5 ? 'warn' : 'good'} />
                <SignalTile icon="clock"      label="Session"      value={formatTime(sessionTime)} state="good" />
              </div>
            </aside>

            <div className="panel score-card">
              <h2 className="panel-title">Focus Score</h2>
              <div
                className="score-ring"
                style={{ '--v': score }}
                role="meter"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={score}
                aria-label="Current focus score"
              >
                <div>
                  <div className="score-value">{score}</div>
                  <small className="score-sub">/ 100</small>
                </div>
              </div>
              <p className="score-caption">
                {score >= 75 ? 'Deep focus' : score >= 50 ? 'Focused' : score >= 25 ? 'Drifting' : 'Distracted'}
              </p>
              <TrendChart data={scoreHistory} />
              <PomodoroTimer running={running} onPhaseChange={handlePhaseChange} />
            </div>

            <section className="panel insight" aria-live="polite" aria-label="AI insight">
              <div className="insight-head">
                <h2 className="panel-title">AI Insight</h2>
                {insight?.personalized && <span className="gemini-tag">Gemini</span>}
              </div>
              <div className="insight-body">
                <div className="insight-block">
                  <span className="panel-title" style={{ margin: 0 }}>Why</span>
                  <p>{insight?.reason ?? 'Analyzing your attention patterns…'}</p>
                </div>
                <div className="insight-block">
                  <span className="panel-title" style={{ margin: 0 }}>Do this next</span>
                  <p className="suggestion">{insight?.suggestion ?? '—'}</p>
                </div>
              </div>
              {apiError && <p className="error" role="alert">Backend unreachable: {apiError}</p>}
            </section>

            {focusMode && task && (
              <section className="panel focus-task" role="status" aria-live="polite">
                <span>Focus on</span>
                <strong>{task}</strong>
              </section>
            )}
          </div>
        ) : (
          <>
            <div className="intro panel">
              <h2>Use Focal at your next live session</h2>
              <p className="muted">
                Open it before a keynote, workshop, or hackathon sprint. It watches
                your attention privately and tells you the <em>one</em> thing to do
                when you start to fade.
              </p>
              <ol>
                <li>Name the session you're in.</li>
                <li>Start — the camera activates locally. Nothing uploads.</li>
                <li>An on-device model tracks face presence, gaze, head pose, blinks, yawns, and drowsiness.</li>
                <li>Every 15 seconds the backend reasons over your signals and — with Gemini on — rewrites the advice for your specific session.</li>
                <li>End the session; Gemini produces a 4-line debrief so a 4-hour event day becomes 4 clean takeaway cards.</li>
              </ol>
              <div className="feature-strip">
                <Feat icon="brain"   title="Reasoning, not alerts" desc="Explains WHY attention drifted, not just that it did." />
                <Feat icon="lock"    title="On-device vision"      desc="Face video never leaves your laptop — it's a room full of strangers." />
                <Feat icon="sparkle" title="Gemini-personalized"   desc="Advice rewritten for the exact session you declared." />
                <Feat icon="chart"   title="Session debrief"       desc="End-of-session JSON report you can save and review." />
              </div>
            </div>
            <HistoryPanel sessions={sessions} onClear={clearSessions} />
          </>
        )}

        {detection.error && <p className="error" role="alert">Face model error: {detection.error}</p>}
      </main>

      {summaryOpen && (
        <SessionSummary
          summary={summary}
          metrics={lastMetrics}
          timeline={lastTimeline}
          source={summarySource}
          loading={summaryLoading}
          error={summaryError}
          onClose={() => setSummaryOpen(false)}
        />
      )}

      <footer>
        <small>
          Focal · built for Prompt Wars · helping humans stay present at every talk.
        </small>
      </footer>
    </div>
  );
}

function SignalTile({ icon, label, value, state }) {
  return (
    <div className="sig" data-state={state}>
      <span className="sig-head">
        <Icon name={icon} size={14} className="sig-icon" />
        {label}
      </span>
      <span className="sig-value">{value}</span>
    </div>
  );
}

function Feat({ icon, title, desc }) {
  return (
    <div className="feat">
      <Icon name={icon} size={20} className="feat-icon" />
      <span className="feat-title">{title}</span>
      <span className="feat-desc">{desc}</span>
    </div>
  );
}

function formatTime(s) {
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r.toString().padStart(2, '0')}`;
}
