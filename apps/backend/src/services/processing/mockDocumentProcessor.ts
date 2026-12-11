import {
  documentSourceTypes,
  type DocumentProcessingContext,
  type IDocumentProcessor,
  type RawBloodPressureCandidate,
  type RawDocumentExtraction,
  type RawHbA1cCandidate,
  type ReadingContextCategory,
} from '@clinicworks/shared';
import { inspectPdfBuffer } from '@clinicworks/shared/utils';

const detectContextCategory = (line: string): ReadingContextCategory => {
  const lower = line.toLowerCase();
  if (/\bgoal\b/.test(lower)) return 'goal';
  if (/\btarget\b/.test(lower)) return 'target';
  if (/\bprevious\b|\bprev\b|\bprior\b/.test(lower)) return 'previous';
  if (/\bhistorical\b|\bhistory\b/.test(lower)) return 'historical';
  if (/\bpast\b/.test(lower)) return 'past';
  if (/\breference\b|\brange\b|\bnormal\s*<\b/.test(lower)) return 'reference_range';
  if (/\bexample\b/.test(lower)) return 'example';
  return 'current';
};

const extractDateFromLine = (line: string): string | null => {
  const isoMatch = line.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (isoMatch) return isoMatch[1];

  const usMatch = line.match(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/);
  if (usMatch) {
    const month = usMatch[1].padStart(2, '0');
    const day = usMatch[2].padStart(2, '0');
    const year = usMatch[3];
    return `${year}-${month}-${day}`;
  }

  return null;
};

const parsePatientAge = (text: string): number | null => {
  const patterns = [
    /\b(?:patient\s+)?age\s*[:=-]?\s*(\d{1,3})\b/i,
    /\b(\d{1,3})\s*(?:-|\s)?(?:year|yr)s?\s*old\b/i,
    /\b(\d{1,3})\s*y\/o\b/i,
  ];
  for (const regex of patterns) {
    const match = text.match(regex);
    if (match) {
      const parsed = Number.parseInt(match[1], 10);
      if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 130) {
        return parsed;
      }
    }
  }
  return null;
};

const parseBpCandidates = (lines: string[]): RawBloodPressureCandidate[] => {
  const candidates: RawBloodPressureCandidate[] = [];
  const bpLineRegex =
    /(?:bp|blood\s+pressure|vitals?)[^0-9\n]*?(\d{2,3})\s*\/\s*(\d{2,3})(?:\s*mmhg)?/gi;

  for (const line of lines) {
    const context = detectContextCategory(line);
    const date = extractDateFromLine(line);
    bpLineRegex.lastIndex = 0;

    let match: RegExpExecArray | null;
    while ((match = bpLineRegex.exec(line)) !== null) {
      candidates.push({
        systolic: Number.parseInt(match[1], 10),
        diastolic: Number.parseInt(match[2], 10),
        measurementDate: date,
        context,
        label: line.slice(0, 80),
      });
    }
  }
  return candidates;
};

const parseHbA1cCandidates = (lines: string[]): RawHbA1cCandidate[] => {
  const candidates: RawHbA1cCandidate[] = [];
  const hba1cRegex = /(?:hb\s*a1c|hba1c|a1c)[^0-9\n]*?(\d{1,2}(?:\.\d{1,2})?)\s*%?/gi;

  for (const line of lines) {
    const context = detectContextCategory(line);
    const date = extractDateFromLine(line);
    hba1cRegex.lastIndex = 0;

    let match: RegExpExecArray | null;
    while ((match = hba1cRegex.exec(line)) !== null) {
      candidates.push({
        value: Number.parseFloat(match[1]),
        measurementDate: date,
        context,
        label: line.slice(0, 80),
      });
    }
  }
  return candidates;
};

export class MockDocumentProcessor implements IDocumentProcessor {
  public getProviderName = (): string => 'mock-local-processor';

  public isMock = (): boolean => true;

  public extract = async (
    fileBuffer: Buffer,
    context: DocumentProcessingContext,
  ): Promise<RawDocumentExtraction> => {
    const lowerName = context.originalFilename.toLowerCase();

    if (lowerName.includes('always-fail') || lowerName.includes('corrupt')) {
      throw new Error(
        'Mock processor simulated an unrecoverable document parsing failure (corrupt or unreadable PDF).',
      );
    }

    if (
      (lowerName.includes('fail') || lowerName.includes('retry-recover')) &&
      context.attemptNumber === 1
    ) {
      throw new Error(
        'Mock processor simulated a transient extraction timeout on attempt 1. Retry this document to verify recovery.',
      );
    }

    const inspection = inspectPdfBuffer(fileBuffer);
    if (!inspection.isValidPdfHeader) {
      throw new Error('Uploaded file does not contain a valid PDF header (%PDF-).');
    }

    if (inspection.hasSelectableText) {
      const lines = inspection.extractedText
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean);

      const patientAge = parsePatientAge(inspection.extractedText);
      const bpCandidates = parseBpCandidates(lines);
      const hba1cCandidates = parseHbA1cCandidates(lines);

      const warnings: string[] = [
        'Processed by local development mock/rule-based parser (not Azure AI Document Intelligence or Azure OpenAI).',
      ];

      if (bpCandidates.length === 0 && hba1cCandidates.length === 0) {
        warnings.push('No BP or HbA1c patterns matched in selectable PDF text.');
      }

      const inferredType =
        bpCandidates.length > 0 && hba1cCandidates.length > 0
          ? 'BOTH'
          : bpCandidates.length > 0
            ? 'BP'
            : hba1cCandidates.length > 0
              ? 'A1C'
              : 'UNKNOWN';

      return {
        documentSourceType: documentSourceTypes.selectableText,
        documentType: inferredType,
        processorProvider: this.getProviderName(),
        isMock: true,
        patientAge,
        bpCandidates,
        hba1cCandidates,
        modelConfidence: null,
        warnings,
      };
    }

    const isPediatricHint = lowerName.includes('pediatric') || lowerName.includes('minor');
    const isScannedHint =
      inspection.hasEmbeddedImageMarkers ||
      lowerName.includes('scanned') ||
      lowerName.includes('scan');

    return {
      documentSourceType: documentSourceTypes.scannedImage,
      documentType: 'BOTH',
      processorProvider: this.getProviderName(),
      isMock: true,
      patientAge: isPediatricHint ? 15 : 54,
      bpCandidates: [
        {
          systolic: 128,
          diastolic: 82,
          measurementDate: '2026-01-15',
          context: 'current',
          label: 'Mock simulated scanned reading',
        },
      ],
      hba1cCandidates: [
        {
          value: 5.8,
          measurementDate: '2026-01-15',
          context: 'current',
          label: 'Mock simulated scanned reading',
        },
      ],
      modelConfidence: null,
      warnings: [
        isScannedHint
          ? 'Detected image-based/scanned PDF with no selectable text. Local mock processor returned simulated placeholder values; real OCR requires Azure AI Document Intelligence.'
          : 'No selectable text detected in PDF. Local mock processor returned simulated placeholder values; real OCR requires Azure AI Document Intelligence.',
      ],
    };
  };
}
