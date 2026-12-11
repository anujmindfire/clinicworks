import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyHbA1c,
  evaluateBloodPressure,
  evaluateClinicalExtraction,
  evaluateHbA1c,
} from '../packages/shared/dist/clinical/index.js';

test('BP-only document classifies as BP and reaches SUCCESS without HbA1c penalty', () => {
  const result = evaluateClinicalExtraction({
    documentSourceType: 'selectable_text',
    documentType: 'BP',
    processorProvider: 'azure-document-intelligence+openai (gpt-4.1-mini)',
    isMock: false,
    patientAge: 48,
    bpCandidates: [
      { systolic: 120, diastolic: 80, measurementDate: '2026-08-12', context: 'goal', label: 'Goal BP' },
      { systolic: 138, diastolic: 88, measurementDate: '2026-08-12', context: 'current', label: 'Blood Pressure' },
    ],
    hba1cCandidates: [],
    modelConfidence: 0.92,
    warnings: [],
  });

  assert.equal(result.documentType, 'BP');
  assert.equal(result.processingStatus, 'SUCCESS');
  assert.equal(result.bloodPressure?.systolic, 138);
  assert.equal(result.bloodPressure?.diastolic, 88);
  assert.equal(result.hba1c, null);
  assert.ok(result.confidenceScore >= 0.9);
});

test('HbA1c-only document classifies as A1C and reaches SUCCESS without BP penalty', () => {
  const result = evaluateClinicalExtraction({
    documentSourceType: 'selectable_text',
    documentType: 'A1C',
    processorProvider: 'azure-document-intelligence+openai (gpt-4.1-mini)',
    isMock: false,
    patientAge: 52,
    bpCandidates: [],
    hba1cCandidates: [
      { value: 7.4, measurementDate: '2026-07-30', context: 'current', label: 'Hemoglobin A1c' },
      { value: 6.5, measurementDate: '2026-07-30', context: 'target', label: 'Target HbA1c' },
    ],
    modelConfidence: 0.94,
    warnings: [],
  });

  assert.equal(result.documentType, 'A1C');
  assert.equal(result.processingStatus, 'SUCCESS');
  assert.equal(result.bloodPressure, null);
  assert.equal(result.hba1c?.value, 7.4);
  assert.equal(result.hba1c?.classification, 'Diabetes');
  assert.ok(result.confidenceScore >= 0.9);
});

test('BP rules omit reading for patients under 18', () => {
  const bp = evaluateBloodPressure(
    [{ systolic: 112, diastolic: 70, measurementDate: '2026-08-10', context: 'current' }],
    15,
  );
  assert.equal(bp.selected, null);
});

test('BP rules select most recent reading when all valid readings have dates', () => {
  const bp = evaluateBloodPressure(
    [
      { systolic: 124, diastolic: 78, measurementDate: '2026-07-01', context: 'current' },
      { systolic: 138, diastolic: 88, measurementDate: '2026-08-12', context: 'current' },
    ],
    45,
  );
  assert.equal(bp.selected?.systolic, 138);
  assert.equal(bp.selected?.diastolic, 88);
  assert.equal(bp.selected?.measurementDate, '2026-08-12');
});

test('BP rules fall back to lowest systolic + diastolic sum when dates cannot determine most recent', () => {
  const bp = evaluateBloodPressure(
    [
      { systolic: 142, diastolic: 90, measurementDate: null, context: 'current' },
      { systolic: 126, diastolic: 82, measurementDate: null, context: 'current' },
    ],
    45,
  );
  assert.equal(bp.selected?.systolic, 126);
  assert.equal(bp.selected?.diastolic, 82);
});

test('BP rules exclude goals, targets, previous/past readings, and incomplete pairs', () => {
  const bp = evaluateBloodPressure(
    [
      { systolic: 120, diastolic: 80, measurementDate: '2026-08-12', context: 'goal' },
      { systolic: 118, diastolic: 76, measurementDate: '2026-08-12', context: 'current', label: 'Previous BP' },
      { systolic: 130, diastolic: null, measurementDate: '2026-08-12', context: 'current' },
      { systolic: 136, diastolic: 84, measurementDate: '2026-08-12', context: 'current' },
    ],
    50,
  );
  assert.equal(bp.selected?.systolic, 136);
  assert.equal(bp.selected?.diastolic, 84);
});

test('HbA1c rules select lowest valid value and apply >5.9 Diabetes / >5.7 Prediabetes / <=5.7 Normal', () => {
  const res = evaluateHbA1c([
    { value: 5.5, measurementDate: '2026-08-12', context: 'reference_range', label: 'Reference < 5.7' },
    { value: 6.4, measurementDate: '2026-08-12', context: 'current' },
    { value: 5.8, measurementDate: '2026-08-05', context: 'current' },
  ]);
  assert.equal(res.selected?.value, 5.8);
  assert.equal(res.selected?.classification, 'Prediabetes');

  assert.equal(classifyHbA1c(6.0), 'Diabetes');
  assert.equal(classifyHbA1c(5.9), 'Prediabetes');
  assert.equal(classifyHbA1c(5.8), 'Prediabetes');
  assert.equal(classifyHbA1c(5.7), 'Normal');
});

test('Unknown document with no extractable measures is flagged NEEDS_REVIEW', () => {
  const result = evaluateClinicalExtraction({
    documentSourceType: 'scanned_image',
    documentType: 'UNKNOWN',
    processorProvider: 'azure-document-intelligence+openai (gpt-4.1-mini)',
    isMock: false,
    patientAge: null,
    bpCandidates: [],
    hba1cCandidates: [],
    modelConfidence: 0.3,
    warnings: ['Insufficient readable text.'],
  });

  assert.equal(result.documentType, 'UNKNOWN');
  assert.equal(result.processingStatus, 'NEEDS_REVIEW');
  assert.ok(result.confidenceScore <= 0.45);
});
