import {
  clinicalLimits,
  documentTypes,
  hba1cClassificationDisclaimer,
  type DocumentType,
} from '../constants/clinical';
import type { ClinicalEvaluationResult, RawDocumentExtraction } from '../types/index';
import { evaluateBloodPressure } from './bloodPressureRules';
import { evaluateHbA1c } from './hba1cRules';
import { evaluateConfidenceAndStatus } from './confidenceService';

const resolveDocumentType = (
  extraction: RawDocumentExtraction,
  hasSelectedBp: boolean,
  hasSelectedHbA1c: boolean,
): DocumentType => {
  const isMinorWithBpContext =
    extraction.patientAge !== null &&
    extraction.patientAge < clinicalLimits.bpMinPatientAge &&
    (extraction.bpCandidates.length > 0 ||
      extraction.documentType === documentTypes.bp ||
      extraction.documentType === documentTypes.both);

  const hasBpSignal = hasSelectedBp || isMinorWithBpContext;
  const hasHbA1cSignal = hasSelectedHbA1c;

  if (hasBpSignal && hasHbA1cSignal) {
    return documentTypes.both;
  }
  if (hasBpSignal) {
    return documentTypes.bp;
  }
  if (hasHbA1cSignal) {
    return documentTypes.a1c;
  }

  // Fallback to candidate mentions or model classification when values were excluded/incomplete
  const hasBpCandidates = extraction.bpCandidates.length > 0;
  const hasHbA1cCandidates = extraction.hba1cCandidates.length > 0;
  if (hasBpCandidates && hasHbA1cCandidates) {
    return documentTypes.both;
  }
  if (hasBpCandidates) {
    return documentTypes.bp;
  }
  if (hasHbA1cCandidates) {
    return documentTypes.a1c;
  }

  if (
    extraction.documentType === documentTypes.bp ||
    extraction.documentType === documentTypes.a1c ||
    extraction.documentType === documentTypes.both
  ) {
    return extraction.documentType;
  }

  return documentTypes.unknown;
};

export const evaluateClinicalExtraction = (
  extraction: RawDocumentExtraction,
): ClinicalEvaluationResult => {
  const bpResult = evaluateBloodPressure(extraction.bpCandidates, extraction.patientAge);
  const hba1cResult = evaluateHbA1c(extraction.hba1cCandidates);
  const documentType = resolveDocumentType(
    extraction,
    bpResult.selected !== null,
    hba1cResult.selected !== null,
  );

  const confidence = evaluateConfidenceAndStatus({
    modelConfidence: extraction.modelConfidence,
    documentSourceType: extraction.documentSourceType,
    documentType,
    isMock: extraction.isMock,
    patientAge: extraction.patientAge,
    bloodPressure: bpResult.selected,
    hba1c: hba1cResult.selected,
    warnings: extraction.warnings,
  });

  const ruleNotes = [
    `Classified document type as ${documentType}.`,
    ...extraction.warnings,
    ...bpResult.notes,
    ...hba1cResult.notes,
    ...confidence.notes,
  ];

  return {
    documentType,
    patientAge: extraction.patientAge,
    bloodPressure: bpResult.selected,
    hba1c: hba1cResult.selected,
    confidenceScore: confidence.confidenceScore,
    processingStatus: confidence.processingStatus,
    metadata: {
      documentSourceType: extraction.documentSourceType,
      processorProvider: extraction.processorProvider,
      isMockProcessed: extraction.isMock,
      confidenceMethod: confidence.confidenceMethod,
      ruleNotes,
      disclaimer: hba1cClassificationDisclaimer,
    },
  };
};
