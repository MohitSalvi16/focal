/**
 * Dependency-free structured logger.
 * Emits single-line JSON in production (parseable by Cloud Logging) and
 * colored text in development for human readability.
 */

import { config } from './config.js';

const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 };

function formatProd(level, msg, fields) {
  return JSON.stringify({
    severity: level.toUpperCase(),
    message: msg,
    ...fields,
    time: new Date().toISOString(),
  });
}

function formatDev(level, msg, fields) {
  const colors = { debug: '\x1b[90m', info: '\x1b[36m', warn: '\x1b[33m', error: '\x1b[31m' };
  const reset = '\x1b[0m';
  const tag = `${colors[level] || ''}[${level}]${reset}`;
  const rest = Object.keys(fields).length ? ' ' + JSON.stringify(fields) : '';
  return `${tag} ${msg}${rest}`;
}

function emit(level, msg, fields = {}) {
  const line = config.isProd ? formatProd(level, msg, fields) : formatDev(level, msg, fields);
  if (LEVELS[level] >= LEVELS.error) console.error(line);
  else console.log(line);
}

export const logger = {
  debug: (msg, fields) => emit('debug', msg, fields),
  info: (msg, fields) => emit('info', msg, fields),
  warn: (msg, fields) => emit('warn', msg, fields),
  error: (msg, fields) => emit('error', msg, fields),
};
