import { clinicalLimits } from '../constants/clinical';
import { normalizeIsoDate, parseIsoDateMs } from '../utils/common';
import type {
  RawBloodPressureCandidate,
  ReadingContextCategory,
  SelectedBloodPressure,
} from '../types/index';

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
  /\b(goal|target|previous|prev|historical|history|past|prior|baseline|reference|example)\b/i;

export interface BloodPressureEvaluation {
  selected: SelectedBloodPressure | null;
  notes: string[];
  excludedCount: number;
}

const isExcludedCandidate = (candidate: RawBloodPressureCandidate): boolean => {
  if (excludedContexts.has(candidate.context)) return true;
  if (candidate.label && excludedLabelPattern.test(candidate.label)) return true;
  return false;
};

const isPhysiologicallyValid = (
  candidate: RawBloodPressureCandidate,
): candidate is RawBloodPressureCandidate & { systolic: number; diastolic: number } => {
  const { systolic, diastolic } = candidate;
  if (systolic === null || diastolic === null) return false;
  if (!Number.isFinite(systolic) || !Number.isFinite(diastolic)) return false;
  if (systolic < clinicalLimits.systolicMin || systolic > clinicalLimits.systolicMax) {
    return false;
  }
  if (diastolic < clinicalLimits.diastolicMin || diastolic > clinicalLimits.diastolicMax) {
    return false;
  }
  return systolic > diastolic;
};

const selectByLowestSum = (
  candidates: Array<{ systolic: number; diastolic: number; measurementDate: string | null }>,
): SelectedBloodPressure => {
  const sorted = [...candidates].sort((a, b) => {
    const sumDiff = a.systolic + a.diastolic - (b.systolic + b.diastolic);
    if (sumDiff !== 0) return sumDiff;
    return a.systolic - b.systolic;
  });

  const best = sorted[0];
  return {
    systolic: Math.round(best.systolic),
    diastolic: Math.round(best.diastolic),
    measurementDate: normalizeIsoDate(best.measurementDate),
  };
};

export const evaluateBloodPressure = (
  candidates: RawBloodPressureCandidate[],
  patientAge: number | null,
): BloodPressureEvaluation => {
  const notes: string[] = [];

  if (patientAge !== null && patientAge < clinicalLimits.bpMinPatientAge) {
    notes.push(
      `Blood Pressure omitted: patient age (${patientAge}) is under ${clinicalLimits.bpMinPatientAge}.`,
    );
    return {
      selected: null,
      notes,
      excludedCount: candidates.length,
    };
  }

  let excludedCount = 0;
  const validCandidates: Array<{
    systolic: number;
    diastolic: number;
    measurementDate: string | null;
    parsedDateMs: number | null;
  }> = [];

  for (const candidate of candidates) {
    if (isExcludedCandidate(candidate) || !isPhysiologicallyValid(candidate)) {
      excludedCount += 1;
      continue;
    }
    validCandidates.push({
      systolic: candidate.systolic,
      diastolic: candidate.diastolic,
      measurementDate: candidate.measurementDate,
      parsedDateMs: parseIsoDateMs(candidate.measurementDate),
    });
  }

  if (excludedCount > 0) {
    notes.push(
      `Filtered out ${excludedCount} non-qualifying BP reading(s) (goal/target/historical/incomplete).`,
    );
  }

  if (validCandidates.length === 0) {
    notes.push('No qualifying Blood Pressure reading found.');
    return { selected: null, notes, excludedCount };
  }

  if (validCandidates.length === 1) {
    const only = validCandidates[0];
    notes.push('Selected single qualifying Blood Pressure reading.');
    return {
      selected: {
        systolic: Math.round(only.systolic),
        diastolic: Math.round(only.diastolic),
        measurementDate: normalizeIsoDate(only.measurementDate),
      },
      notes,
      excludedCount,
    };
  }

  const allHaveDates = validCandidates.every((c) => c.parsedDateMs !== null);
  if (allHaveDates) {
    const maxDateMs = Math.max(...validCandidates.map((c) => c.parsedDateMs as number));
    const mostRecentGroup = validCandidates.filter((c) => c.parsedDateMs === maxDateMs);

    if (mostRecentGroup.length === 1) {
      const winner = mostRecentGroup[0];
      notes.push(
        `Selected most recent Blood Pressure reading from ${normalizeIsoDate(winner.measurementDate)} among ${validCandidates.length} valid readings.`,
      );
      return {
        selected: {
          systolic: Math.round(winner.systolic),
          diastolic: Math.round(winner.diastolic),
          measurementDate: normalizeIsoDate(winner.measurementDate),
        },
        notes,
        excludedCount,
      };
    }

    const tieWinner = selectByLowestSum(mostRecentGroup);
    notes.push(
      `Multiple BP readings shared the most recent date; selected lowest systolic+diastolic sum (${tieWinner.systolic}/${tieWinner.diastolic}).`,
    );
    return { selected: tieWinner, notes, excludedCount };
  }

  const lowestSumWinner = selectByLowestSum(validCandidates);
  notes.push(
    `Most recent BP reading could not be determined; selected lowest systolic+diastolic sum (${lowestSumWinner.systolic}/${lowestSumWinner.diastolic}).`,
  );
  return { selected: lowestSumWinner, notes, excludedCount };
};
