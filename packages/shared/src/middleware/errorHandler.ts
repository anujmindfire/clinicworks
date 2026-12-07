import type { NextFunction, Request, Response } from 'express';
import Joi from 'joi';
import multer from 'multer';
import { AppError } from '../utils/errors';
import { sendError } from '../utils/response';
import { logger } from '../config/logger';
import { env } from '../config/env';
import { telemetry } from '../telemetry/index';

export const notFoundHandler = (_req: Request, res: Response): void => {
  sendError(res, 404, 'ROUTE_NOT_FOUND', 'The requested API endpoint does not exist.');
};

export const errorHandler = (
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
): void => {
  if (err instanceof AppError) {
    if (err.statusCode >= 500) {
      logger.error({ err, path: req.path, method: req.method }, err.message);
      telemetry.trackException(err, {
        category: 'api_failure',
        code: err.code,
        path: req.path,
        method: req.method,
      });
    } else {
      logger.warn({ code: err.code, path: req.path, method: req.method }, err.message);
    }
    sendError(res, err.statusCode, err.code, err.message, err.details);
    return;
  }

  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      sendError(
        res,
        413,
        'FILE_TOO_LARGE',
        `Uploaded file exceeds the maximum allowed size of ${env.MAX_UPLOAD_SIZE_MB} MB.`,
      );
      return;
    }
    sendError(res, 400, 'UPLOAD_ERROR', err.message);
    return;
  }

  if (Joi.isError(err)) {
    sendError(
      res,
      400,
      'VALIDATION_ERROR',
      'Request validation failed.',
      err.details.map((d) => ({ field: d.path.join('.'), message: d.message })),
    );
    return;
  }

  logger.error({ err, path: req.path, method: req.method }, 'Unhandled server error');
  telemetry.trackException(err instanceof Error ? err : new Error('Unhandled server error'), {
    category: 'api_failure',
    path: req.path,
    method: req.method,
  });

  const safeMessage =
    env.NODE_ENV === 'production'
      ? 'An unexpected internal server error occurred.'
      : err instanceof Error
        ? err.message
        : 'An unexpected internal server error occurred.';

  sendError(res, 500, 'INTERNAL_SERVER_ERROR', safeMessage);
};
