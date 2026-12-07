import axios from 'axios';
import type { ApiErrorResponse } from '../types/index';

const baseURL = import.meta.env.VITE_API_BASE_URL || '/api';

export const apiClient = axios.create({
  baseURL,
  timeout: 30_000,
  headers: {
    Accept: 'application/json',
  },
});

export const extractApiErrorMessage = (
  err: unknown,
  fallback = 'An unexpected error occurred.',
): string => {
  if (axios.isAxiosError<ApiErrorResponse>(err)) {
    const serverMessage = err.response?.data?.error?.message;
    if (serverMessage) return serverMessage;
    if (err.code === 'ECONNABORTED') {
      return 'Request timed out. Please verify the backend service is running.';
    }
    if (!err.response) {
      return 'Unable to reach the ClinicWorks backend API. Please check your connection or server status.';
    }
    return err.message || fallback;
  }
  if (err instanceof Error) {
    return err.message;
  }
  return fallback;
};
