import type { Response } from 'express';
import type { ApiErrorResponse, ApiSuccessResponse } from '../types/index';

export const sendSuccess = <T, M = Record<string, unknown>>(
  res: Response,
  data: T,
  statusCode = 200,
  meta?: M,
): Response<ApiSuccessResponse<T, M>> => {
  const payload: ApiSuccessResponse<T, M> = meta
    ? { success: true, data, meta }
    : { success: true, data };
  return res.status(statusCode).json(payload);
};

export const sendError = (
  res: Response,
  statusCode: number,
  code: string,
  message: string,
  details?: unknown,
): Response<ApiErrorResponse> => {
  const payload: ApiErrorResponse = {
    success: false,
    error: details !== undefined ? { code, message, details } : { code, message },
  };
  return res.status(statusCode).json(payload);
};
