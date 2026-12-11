import { clinicalLimits } from '@clinicworks/shared';
import type { DocumentType, ExtractedResultRecord } from '../types';

export { formatConfidencePercent, formatFileSize } from '@clinicworks/shared';

export const formatShortDocumentId = (id: string): string => id.slice(0, 8).toUpperCase();

export const formatDateTime = (iso: string | null): string => {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

export const formatDateOnly = (iso: string | null): string => {
  if (!iso) return 'Not specified';
  const parsed = new Date(`${iso.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
};

export const formatDurationMs = (startedAt: string, completedAt: string | null): string => {
  if (!completedAt) return 'In progress';
  const diff = new Date(completedAt).getTime() - new Date(startedAt).getTime();
  if (Number.isNaN(diff) || diff < 0) return '—';
  if (diff < 1000) return `${diff} ms`;
  return `${(diff / 1000).toFixed(2)} s`;
};

export const isBloodPressureExcludedForAge = (result: ExtractedResultRecord | null): boolean =>
  result?.patientAge !== null &&
  result?.patientAge !== undefined &&
  result.patientAge < clinicalLimits.bpMinPatientAge;

export const formatBloodPressure = (result: ExtractedResultRecord | null): string => {
  if (result?.systolic !== null && result?.systolic !== undefined) {
    return `${result.systolic}/${result.diastolic} mmHg`;
  }
  return isBloodPressureExcludedForAge(result) ? 'Excluded (<18y)' : '—';
};

export const formatHbA1cWithClassification = (result: ExtractedResultRecord | null): string => {
  if (result?.hba1cValue === null || result?.hba1cValue === undefined) {
    return '—';
  }
  return result.hba1cClassification
    ? `${result.hba1cValue}% (${result.hba1cClassification})`
    : `${result.hba1cValue}%`;
};

export const formatPrimaryMeasureDate = (
  documentType: DocumentType | null,
  result: ExtractedResultRecord | null,
): string => {
  if (!result) return '—';
  if (documentType === 'BP') {
    return result.bpMeasurementDate ? formatDateOnly(result.bpMeasurementDate) : '—';
  }
  if (documentType === 'A1C') {
    return result.hba1cMeasurementDate ? formatDateOnly(result.hba1cMeasurementDate) : '—';
  }
  const bpDate = result.bpMeasurementDate ? formatDateOnly(result.bpMeasurementDate) : null;
  const a1cDate = result.hba1cMeasurementDate ? formatDateOnly(result.hba1cMeasurementDate) : null;
  if (bpDate && a1cDate && bpDate !== a1cDate) {
    return `BP: ${bpDate} / A1C: ${a1cDate}`;
  }
  return bpDate ?? a1cDate ?? '—';
};
