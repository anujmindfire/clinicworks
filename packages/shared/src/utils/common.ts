/**
 * Common reusable utility functions shared across backend and frontend workspaces.
 * Uses arrow functions throughout.
 */

export const parseIsoDateMs = (dateValue: string | null | undefined): number | null => {
  if (!dateValue) return null;
  const trimmed = dateValue.trim();
  if (!trimmed) return null;
  const ms = Date.parse(trimmed);
  return Number.isNaN(ms) ? null : ms;
};

export const normalizeIsoDate = (dateValue: string | null | undefined): string | null => {
  const ms = parseIsoDateMs(dateValue);
  if (ms === null) return null;
  return new Date(ms).toISOString().slice(0, 10);
};

export const clampScore = (score: number, min = 0.05, max = 0.99): number => {
  const clamped = Math.max(min, Math.min(max, score));
  return Math.round(clamped * 1000) / 1000;
};

export const sanitizeFilename = (filename: string, maxLength = 255): string =>
  filename.replace(/[\r\n\0]/g, '_').slice(0, maxLength);

export const formatFileSize = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

export const formatConfidencePercent = (score: number | null): string => {
  if (score === null || !Number.isFinite(score)) return '—';
  return `${Math.round(score * 100)}%`;
};

export const isValidPdfExtension = (filename: string): boolean =>
  filename.toLowerCase().endsWith('.pdf');
