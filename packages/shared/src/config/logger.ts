import pino from 'pino';
import { env } from './env';

export const logger = pino({
  level: env.NODE_ENV === 'test' ? 'silent' : env.LOG_LEVEL,
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      'req.headers["x-functions-key"]',
      'req.body',
      'res.body',
      '*.password',
      '*.apiKey',
      '*.accessToken',
      '*.token',
      '*.connectionString',
      '*.triggerUrl',
      '*.rawText',
      '*.ocrText',
      '*.prompt',
      '*.fileBuffer',
    ],
    censor: '[REDACTED]',
  },
  base: {
    service: process.env.SERVICE_NAME ?? 'clinicworks-backend',
    env: env.NODE_ENV,
  },
  timestamp: pino.stdTimeFunctions.isoTime,
});

export type AppLogger = typeof logger;
