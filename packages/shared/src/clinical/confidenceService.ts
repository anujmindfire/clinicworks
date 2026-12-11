import {
  clinicalLimits,
  confidenceThresholds,
  documentSourceTypes,
  documentTypes,
  processingStatus,
  type ProcessingStatus,
} from '../constants/clinical';
import { clampScore } from '../utils/common';
import type { ConfidenceAssessment, ConfidenceInput } from '../types/index';

export const evaluateConfidenceAndStatus = (input: ConfidenceInput): ConfidenceAssessment => {
  const notes: string[] = [];
  const bpExcludedForMinor =
    input.patientAge !== null && input.patientAge < clinicalLimits.bpMinPatientAge;
  const hasBpSatisfied = input.bloodPressure !== null || bpExcludedForMinor;
  const hasHbA1c = input.hba1c !== null;

  // Completeness is evaluated against the classified document type (BP-only, A1C-only, or BOTH)
  const isCompleteForDocumentType =
    input.documentType === documentTypes.bp
      ? hasBpSatisfied
      : input.documentType === documentTypes.a1c
        ? hasHbA1c
        : input.documentType === documentTypes.both
          ? hasBpSatisfied && hasHbA1c
          : false;

  let score: number;
  let confidenceMethod: 'model' | 'heuristic';

  if (
    input.modelConfidence !== null &&
    Number.isFinite(input.modelConfidence) &&
    input.modelConfidence >= 0 &&
    input.modelConfidence <= 1
  ) {
    confidenceMethod = 'model';
    score = input.modelConfidence;
    if (!isCompleteForDocumentType) {
      score -= 0.12;
      notes.push(
        `Adjusted model confidence downward due to incomplete extraction for document type ${input.documentType}.`,
      );
    }
    if (input.warnings.length > 0) {
      score -= Math.min(0.2, input.warnings.length * 0.05);
    }
    score = clampScore(score);
  } else {
    confidenceMethod = 'heuristic';
    let baseScore = 0.3;
    if (input.documentSourceType === documentSourceTypes.selectableText) {
      baseScore = 0.55;
    } else if (input.documentSourceType === documentSourceTypes.hybrid) {
      baseScore = 0.45;
    } else if (input.documentSourceType === documentSourceTypes.scannedImage) {
      baseScore = 0.4;
    }

    let completenessBonus = 0;
    if (input.documentType === documentTypes.bp) {
      if (hasBpSatisfied) completenessBonus = 0.4;
    } else if (input.documentType === documentTypes.a1c) {
      if (hasHbA1c) completenessBonus = 0.4;
    } else if (input.documentType === documentTypes.both) {
      if (hasBpSatisfied) completenessBonus += 0.2;
      if (hasHbA1c) completenessBonus += 0.2;
    }

    const hasDates =
      (input.bloodPressure === null || input.bloodPressure.measurementDate !== null) &&
      (input.hba1c === null || input.hba1c.measurementDate !== null) &&
      (input.bloodPressure !== null || input.hba1c !== null);
    const dateBonus = hasDates ? 0.04 : 0;

    const warningPenalty = Math.min(0.32, input.warnings.length * 0.08);
    score = clampScore(baseScore + completenessBonus + dateBonus - warningPenalty);

    notes.push(
      `Computed heuristic confidence (${score}) from source=${input.documentSourceType}, type=${input.documentType}, complete=${isCompleteForDocumentType ? 'yes' : 'no'}.`,
    );
  }

  let resolvedStatus: ProcessingStatus;

  if (!input.bloodPressure && !input.hba1c && !bpExcludedForMinor) {
    resolvedStatus = processingStatus.needsReview;
    score = Math.min(score, 0.45);
    notes.push('Flagged as Needs Review: neither Blood Pressure nor HbA1c could be extracted.');
  } else if (input.documentSourceType === documentSourceTypes.scannedImage && input.isMock) {
    resolvedStatus = processingStatus.needsReview;
    score = Math.min(score, 0.68);
    notes.push(
      'Flagged as Needs Review: scanned/image-based PDF requires real OCR (Azure AI Document Intelligence) for verification.',
    );
  } else if (score >= confidenceThresholds.successMin && isCompleteForDocumentType) {
    resolvedStatus = processingStatus.success;
  } else {
    resolvedStatus = processingStatus.needsReview;
    if (!isCompleteForDocumentType) {
      notes.push(
        `Flagged as Needs Review: expected clinical value(s) for document type ${input.documentType} could not be reliably extracted.`,
      );
    } else if (score < confidenceThresholds.successMin) {
      notes.push(
        `Flagged as Needs Review: confidence (${score}) is below auto-approval threshold (${confidenceThresholds.successMin}).`,
      );
    }
  }

  return {
    confidenceScore: clampScore(score),
    confidenceMethod,
    processingStatus: resolvedStatus,
    notes,
  };
};
