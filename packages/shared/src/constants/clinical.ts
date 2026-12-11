export const processingStatus = {
  pending: 'PENDING',
  processing: 'PROCESSING',
  success: 'SUCCESS',
  needsReview: 'NEEDS_REVIEW',
  failed: 'FAILED',
} as const;

export type ProcessingStatus = (typeof processingStatus)[keyof typeof processingStatus];

export const documentTypes = {
  bp: 'BP',
  a1c: 'A1C',
  both: 'BOTH',
  unknown: 'UNKNOWN',
} as const;

export type DocumentType = (typeof documentTypes)[keyof typeof documentTypes];

/**
 * Assignment-specific HbA1c classification labels.
 * IMPORTANT: Assignment-specific business classifications only — NOT clinical diagnoses.
 */
export const hba1cClassification = {
  diabetes: 'Diabetes',
  prediabetes: 'Prediabetes',
  normal: 'Normal',
} as const;

export type HbA1cClassification = (typeof hba1cClassification)[keyof typeof hba1cClassification];

/**
 * Assignment-specific HbA1c classification thresholds.
 * Always evaluate diabetesGt (5.9) BEFORE prediabetesGt (5.7).
 */
export const hba1cThresholds = {
  diabetesGt: 5.9,
  prediabetesGt: 5.7,
} as const;

export const hba1cClassificationDisclaimer =
  'Assignment-specific classification only; not a clinical diagnosis.';

export const clinicalLimits = {
  bpMinPatientAge: 18,
  systolicMin: 50,
  systolicMax: 300,
  diastolicMin: 30,
  diastolicMax: 200,
  hba1cMin: 2.0,
  hba1cMax: 25.0,
} as const;

export const confidenceThresholds = {
  successMin: 0.8,
  needsReviewMin: 0.5,
} as const;

export const uploadConstraints = {
  maxFileSizeBytes: 10 * 1024 * 1024,
  allowedMimeTypes: ['application/pdf'] as readonly string[],
  allowedExtensions: ['.pdf'] as readonly string[],
} as const;

export const documentSourceTypes = {
  selectableText: 'selectable_text',
  scannedImage: 'scanned_image',
  hybrid: 'hybrid',
  unknown: 'unknown',
} as const;

export type DocumentSourceType = (typeof documentSourceTypes)[keyof typeof documentSourceTypes];
