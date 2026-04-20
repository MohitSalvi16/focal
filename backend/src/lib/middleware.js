import crypto from 'node:crypto';
import { logger } from './logger.js';

/**
 * Attach a request ID for traceability across logs and clients.
 * Respects an upstream X-Request-Id (Cloud Run propagates this).
 */
export function requestId(req, res, next) {
  const incoming = req.header('x-request-id');
  const id = incoming && /^[\w-]{8,64}$/.test(incoming) ? incoming : crypto.randomUUID();
  req.id = id;
  res.setHeader('x-request-id', id);
  next();
}

/**
 * One log line per request with method, path, status, duration.
 */
export function requestLogger(req, res, next) {
  const start = process.hrtime.bigint();
  res.on('finish', () => {
    const ms = Number(process.hrtime.bigint() - start) / 1e6;
    logger.info('http_request', {
      requestId: req.id,
      method: req.method,
      path: req.path,
      status: res.statusCode,
      durationMs: Math.round(ms),
    });
  });
  next();
}

/**
 * Central error handler. Never leak stack traces to the client.
 */
export function errorHandler(err, req, res, _next) {
  logger.error('unhandled_error', {
    requestId: req.id,
    message: err.message,
    stack: err.stack,
  });
  if (res.headersSent) return;
  res.status(err.status || 500).json({
    error: err.expose ? err.message : 'Internal server error',
    requestId: req.id,
  });
}
