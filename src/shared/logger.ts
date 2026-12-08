import pino from 'pino';

const REDACTED_PATHS = [
  'BOT_TOKEN',
  'botToken',
  'token',
  'password',
  'DB_PASSWORD',
  'DATABASE_URL',
  '*.BOT_TOKEN',
  '*.botToken',
  '*.token',
  '*.password',
  '*.authorization',
  'req.headers.authorization',
  'request.headers.authorization',
  'err.config.headers.Authorization',
  'err.config.headers.authorization',
  'err.request.headers.authorization',
];

export type Logger = pino.Logger;

export function createLogger(level: string): Logger {
  return pino({
    level,
    base: { service: 'infinity-war' },
    redact: {
      paths: REDACTED_PATHS,
      censor: '[REDACTED]',
    },
    serializers: {
      err: pino.stdSerializers.err,
      error: pino.stdSerializers.err,
    },
  });
}
