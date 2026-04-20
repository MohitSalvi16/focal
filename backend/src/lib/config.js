/**
 * Runtime config with validation + sensible defaults.
 * Fails fast on invalid values so misconfigured deployments never silently
 * misbehave.
 */

function env(name, fallback) {
  const v = process.env[name];
  return v !== undefined && v !== '' ? v : fallback;
}

function num(name, fallback) {
  const v = process.env[name];
  if (!v) return fallback;
  const n = Number(v);
  if (!Number.isFinite(n)) {
    throw new Error(`Invalid number for ${name}: ${v}`);
  }
  return n;
}

function list(name, fallback = []) {
  const v = process.env[name];
  if (!v) return fallback;
  return v.split(',').map((s) => s.trim()).filter(Boolean);
}

const NODE_ENV = env('NODE_ENV', 'development');

export const config = Object.freeze({
  nodeEnv: NODE_ENV,
  isProd: NODE_ENV === 'production',
  port: num('PORT', 8787),
  corsOrigins: list('ALLOWED_ORIGINS', NODE_ENV === 'production' ? [] : ['*']),
  rateLimit: {
    windowMs: num('RATE_LIMIT_WINDOW_MS', 60_000),
    max: num('RATE_LIMIT_MAX', 120),
  },
  firebase: {
    projectId: env('FIREBASE_PROJECT_ID', ''),
    enabled: Boolean(env('FIREBASE_PROJECT_ID', '')),
  },
  gemini: {
    enabled: Boolean(env('GEMINI_API_KEY', '')),
  },
  version: env('APP_VERSION', 'dev'),
});
