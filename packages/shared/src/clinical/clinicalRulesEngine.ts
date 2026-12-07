import { hba1cClassificationDisclaimer } from '../constants/clinical';
import type { ClinicalEvaluationResult, RawDocumentExtraction } from '../types/index';
import { evaluateBloodPressure } from './bloodPressureRules';
import { evaluateHbA1c } from './hba1cRules';
import { evaluateConfidenceAndStatus } from './confidenceService';

export const evaluateClinicalExtraction = (
  extraction: RawDocumentExtraction,
): ClinicalEvaluationResult => {
  const bpResult = evaluateBloodPressure(extraction.bpCandidates, extraction.patientAge);
  const hba1cResult = evaluateHbA1c(extraction.hba1cCandidates);

  const confidence = evaluateConfidenceAndStatus({
    modelConfidence: extraction.modelConfidence,
    documentSourceType: extraction.documentSourceType,
    isMock: extraction.isMock,
    patientAge: extraction.patientAge,
    bloodPressure: bpResult.selected,
    hba1c: hba1cResult.selected,
    warnings: extraction.warnings,
  });

  const ruleNotes = [
    ...extraction.warnings,
    ...bpResult.notes,
    ...hba1cResult.notes,
    ...confidence.notes,
  ];

  return {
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
