import {
  clinicalLimits,
  hba1cClassification,
  hba1cThresholds,
  type HbA1cClassification,
} from '../constants/clinical';
import { normalizeIsoDate, parseIsoDateMs } from '../utils/common';
import type { RawHbA1cCandidate, ReadingContextCategory, SelectedHbA1c } from '../types/index';

const excludedContexts = new Set<ReadingContextCategory>([
  'goal',
  'target',
  'previous',
  'historical',
  'past',
  'reference_range',
  'example',
]);

const excludedLabelPattern =
  /\b(goal|target|previous|prev|historical|history|past|prior|reference|range|example|normal range|cutoff)\b/i;

export interface HbA1cEvaluation {
  selected: SelectedHbA1c | null;
  notes: string[];
  excludedCount: number;
}

export const classifyHbA1c = (value: number): HbA1cClassification => {
  if (value > hba1cThresholds.diabetesGt) {
    return hba1cClassification.diabetes;
  }
  if (value > hba1cThresholds.prediabetesGt) {
    return hba1cClassification.prediabetes;
  }
  return hba1cClassification.normal;
};

const isExcludedCandidate = (candidate: RawHbA1cCandidate): boolean => {
  if (excludedContexts.has(candidate.context)) return true;
  if (candidate.label && excludedLabelPattern.test(candidate.label)) return true;
  return false;
};

const isValidHbA1cValue = (
  candidate: RawHbA1cCandidate,
): candidate is RawHbA1cCandidate & { value: number } => {
  if (candidate.value === null || !Number.isFinite(candidate.value)) return false;
  return candidate.value >= clinicalLimits.hba1cMin && candidate.value <= clinicalLimits.hba1cMax;
};

export const evaluateHbA1c = (candidates: RawHbA1cCandidate[]): HbA1cEvaluation => {
  const notes: string[] = [];
  let excludedCount = 0;

  const validCandidates: Array<{
    value: number;
    measurementDate: string | null;
    parsedDateMs: number | null;
  }> = [];

  for (const candidate of candidates) {
    if (isExcludedCandidate(candidate) || !isValidHbA1cValue(candidate)) {
      excludedCount += 1;
      continue;
    }
    validCandidates.push({
      value: Math.round(candidate.value * 100) / 100,
      measurementDate: candidate.measurementDate,
      parsedDateMs: parseIsoDateMs(candidate.measurementDate),
    });
  }

  if (excludedCount > 0) {
    notes.push(
      `Filtered out ${excludedCount} non-qualifying HbA1c value(s) (goal/target/historical/reference range).`,
    );
  }

  if (validCandidates.length === 0) {
    notes.push('No qualifying HbA1c value found.');
    return { selected: null, notes, excludedCount };
  }

  validCandidates.sort((a, b) => {
    if (a.value !== b.value) return a.value - b.value;
    const aMs = a.parsedDateMs ?? -Infinity;
    const bMs = b.parsedDateMs ?? -Infinity;
    return bMs - aMs;
  });

  const best = validCandidates[0];
  const classification = classifyHbA1c(best.value);

  notes.push(
    validCandidates.length > 1
      ? `Selected lowest HbA1c value (${best.value}%) among ${validCandidates.length} qualifying readings.`
      : `Selected single qualifying HbA1c value (${best.value}%).`,
  );

  return {
    selected: {
      value: best.value,
      measurementDate: normalizeIsoDate(best.measurementDate),
      classification,
    },
    notes,
    excludedCount,
  };
};
