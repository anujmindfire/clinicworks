import { DefaultAzureCredential } from '@azure/identity';
import Joi from 'joi';
import {
  documentSourceTypes,
  documentTypes,
  type DocumentType,
} from '../constants/clinical';
import type {
  AzureAiProcessorConfig,
  DocumentProcessingContext,
  IDocumentProcessor,
  RawBloodPressureCandidate,
  RawDocumentExtraction,
  RawHbA1cCandidate,
  ReadingContextCategory,
} from '../types/index';
import { ConfigurationError, ProcessingError } from '../utils/errors';
import { inspectPdfBuffer } from '../utils/pdfTextExtractor';
import { logger } from '../config/logger';
import { telemetry } from '../telemetry/index';

const cognitiveServicesScope = 'https://cognitiveservices.azure.com/.default';
const validDocumentTypes: DocumentType[] = [
  documentTypes.bp,
  documentTypes.a1c,
  documentTypes.both,
  documentTypes.unknown,
];
const validReadingContexts: ReadingContextCategory[] = [
  'current',
  'goal',
  'target',
  'previous',
  'historical',
  'past',
  'reference_range',
  'example',
];

interface DocumentIntelligenceWord {
  confidence?: number;
}

interface DocumentIntelligencePage {
  words?: DocumentIntelligenceWord[];
}

interface DocumentIntelligenceAnalyzeResult {
  content?: string;
  pages?: DocumentIntelligencePage[];
}

interface DocumentIntelligencePollResponse {
  status?: 'notStarted' | 'running' | 'succeeded' | 'failed';
  analyzeResult?: DocumentIntelligenceAnalyzeResult;
  error?: {
    code?: string;
    message?: string;
  };
}

interface OpenAiChatResponse {
  choices?: Array<{
    message?: {
      content?: string | null;
    };
  }>;
  error?: {
    code?: string;
    message?: string;
  };
}

interface ValidatedOpenAiExtraction {
  documentType: DocumentType;
  patientAge: number | null;
  bpCandidates: RawBloodPressureCandidate[];
  hba1cCandidates: RawHbA1cCandidate[];
  modelConfidence: number | null;
  warnings: string[];
}

const openAiExtractionSchema = Joi.object<ValidatedOpenAiExtraction>({
  documentType: Joi.string()
    .uppercase()
    .valid(...validDocumentTypes)
    .default(documentTypes.unknown),
  // Keep numeric validation permissive so OCR typos or out-of-range values are filtered by
  // deterministic clinical rules rather than failing the entire extraction request.
  patientAge: Joi.number().min(0).max(150).allow(null).default(null),
  bpCandidates: Joi.array()
    .items(
      Joi.object<RawBloodPressureCandidate>({
        systolic: Joi.number().allow(null).default(null),
        diastolic: Joi.number().allow(null).default(null),
        measurementDate: Joi.string().trim().max(32).allow(null, '').default(null),
        context: Joi.string()
          .valid(...validReadingContexts)
          .default('current'),
        label: Joi.string().trim().max(120).allow('').optional(),
      }),
    )
    .default([]),
  hba1cCandidates: Joi.array()
    .items(
      Joi.object<RawHbA1cCandidate>({
        value: Joi.number().allow(null).default(null),
        measurementDate: Joi.string().trim().max(32).allow(null, '').default(null),
        context: Joi.string()
          .valid(...validReadingContexts)
          .default('current'),
        label: Joi.string().trim().max(120).allow('').optional(),
      }),
    )
    .default([]),
  modelConfidence: Joi.number().min(0).max(1).allow(null).default(null),
  warnings: Joi.array().items(Joi.string().trim().max(240)).max(20).default([]),
}).unknown(true);

const clinicalExtractionSystemPrompt = [
  'You are a clinical document measurement extraction assistant.',
  'Extract ONLY non-PII structured clinical measurements from the provided OCR text.',
  'NEVER include patient names, dates of birth, addresses, phone numbers, medical record numbers, or other PII in your response.',
  'Return strictly valid JSON with this exact schema:',
  '{',
  '  "documentType": "BP" | "A1C" | "BOTH" | "UNKNOWN",',
  '  "patientAge": number | null,',
  '  "bpCandidates": [',
  '    { "systolic": number | null, "diastolic": number | null, "measurementDate": "YYYY-MM-DD" | null, "context": "current"|"goal"|"target"|"previous"|"historical"|"past"|"reference_range"|"example", "label": string }',
  '  ],',
  '  "hba1cCandidates": [',
  '    { "value": number | null, "measurementDate": "YYYY-MM-DD" | null, "context": "current"|"goal"|"target"|"previous"|"historical"|"past"|"reference_range"|"example", "label": string }',
  '  ],',
  '  "modelConfidence": number | null,',
  '  "warnings": string[]',
  '}',
  'Rules:',
  '- Set documentType to "BP" if the document contains Blood Pressure information, "A1C" if it contains HbA1c/Hemoglobin A1c information, "BOTH" if it contains both measures, or "UNKNOWN" if neither is present.',
  '- Extract ALL Blood Pressure (systolic/diastolic) and HbA1c (%) mentions with accurate context labels so downstream deterministic clinical rules can filter them.',
  '- Mark goals, targets, previous/historical readings, reference ranges, and examples with the appropriate context value.',
  '- Convert measurement dates to ISO YYYY-MM-DD when unambiguous; otherwise use null.',
  '- Do NOT invent values when information cannot be reliably determined.',
  '- Set modelConfidence between 0 and 1 reflecting clarity and completeness of the extracted values.',
  '- Keep warnings concise and strictly non-PII.',
].join('\n');

const sleep = async (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

const computeAverageOcrConfidence = (pages?: DocumentIntelligencePage[]): number | null => {
  if (!pages || pages.length === 0) return null;
  let sum = 0;
  let count = 0;

  for (const page of pages) {
    if (!page.words) continue;
    for (const word of page.words) {
      if (typeof word.confidence === 'number' && Number.isFinite(word.confidence)) {
        sum += word.confidence;
        count += 1;
      }
    }
  }

  if (count === 0) return null;
  return Math.round((sum / count) * 1000) / 1000;
};

export class AzureDocumentProcessorAdapter implements IDocumentProcessor {
  private readonly documentIntelligenceEndpoint: string;
  private readonly documentIntelligenceApiVersion: string;
  private readonly openAiEndpoint: string;
  private readonly openAiDeploymentName: string;
  private readonly openAiApiVersion: string;
  private readonly credential: DefaultAzureCredential;

  constructor(config: AzureAiProcessorConfig) {
    const diEndpoint = config.documentIntelligenceEndpoint.trim().replace(/\/+$/, '');
    const oaiEndpoint = config.openAiEndpoint.trim().replace(/\/+$/, '');
    const deploymentName = config.openAiDeploymentName.trim();

    if (!diEndpoint) {
      throw new ConfigurationError(
        'AZURE_DOCUMENT_INTELLIGENCE_ENDPOINT is required for Azure AI document processing.',
      );
    }
    if (!oaiEndpoint || !deploymentName) {
      throw new ConfigurationError(
        'AZURE_OPENAI_ENDPOINT and AZURE_OPENAI_DEPLOYMENT_NAME are required for Azure AI document processing.',
      );
    }

    this.documentIntelligenceEndpoint = diEndpoint;
    this.documentIntelligenceApiVersion = config.documentIntelligenceApiVersion ?? '2024-11-30';
    this.openAiEndpoint = oaiEndpoint;
    this.openAiDeploymentName = deploymentName;
    this.openAiApiVersion = config.openAiApiVersion ?? '2024-10-21';
    this.credential = new DefaultAzureCredential();
  }

  public getProviderName = (): string =>
    `azure-document-intelligence+openai (${this.openAiDeploymentName})`;

  public isMock = (): boolean => false;

  private getAccessToken = async (): Promise<string> => {
    const tokenResponse = await this.credential.getToken(cognitiveServicesScope);
    if (!tokenResponse?.token) {
      throw new ProcessingError('Failed to acquire Microsoft Entra ID token for Azure AI services.');
    }
    return tokenResponse.token;
  };

  private runDocumentIntelligenceOcr = async (
    fileBuffer: Buffer,
    context: DocumentProcessingContext,
  ): Promise<{ text: string; ocrConfidence: number | null; pageCount: number }> => {
    const startedAt = Date.now();
    try {
      const accessToken = await this.getAccessToken();
      const analyzeUrl = `${this.documentIntelligenceEndpoint}/documentintelligence/documentModels/prebuilt-read:analyze?api-version=${encodeURIComponent(this.documentIntelligenceApiVersion)}`;

      const submitResponse = await fetch(analyzeUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/pdf',
        },
        body: new Uint8Array(fileBuffer),
        signal: AbortSignal.timeout(30_000),
      });

      if (!submitResponse.ok) {
        throw new ProcessingError(
          `Azure Document Intelligence submit failed with HTTP ${submitResponse.status}.`,
        );
      }

      const operationLocation = submitResponse.headers.get('operation-location');
      if (!operationLocation) {
        throw new ProcessingError(
          'Azure Document Intelligence did not return an operation-location header.',
        );
      }

      const maxAttempts = 45;
      for (let pollAttempt = 1; pollAttempt <= maxAttempts; pollAttempt += 1) {
        await sleep(Math.min(1000 + pollAttempt * 250, 3000));

        const pollResponse = await fetch(operationLocation, {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
          signal: AbortSignal.timeout(20_000),
        });

        if (!pollResponse.ok) {
          throw new ProcessingError(
            `Azure Document Intelligence polling failed with HTTP ${pollResponse.status}.`,
          );
        }

        const payload = (await pollResponse.json()) as DocumentIntelligencePollResponse;

        if (payload.status === 'succeeded') {
          const text = payload.analyzeResult?.content?.trim() ?? '';
          const ocrConfidence = computeAverageOcrConfidence(payload.analyzeResult?.pages);
          const pageCount = payload.analyzeResult?.pages?.length ?? 0;

          logger.info(
            {
              documentId: context.documentId,
              attemptNumber: context.attemptNumber,
              pageCount,
              ocrConfidence,
              durationMs: Date.now() - startedAt,
            },
            'Azure Document Intelligence OCR completed',
          );

          return { text, ocrConfidence, pageCount };
        }

        if (payload.status === 'failed') {
          const code = payload.error?.code ?? 'OCR_FAILED';
          throw new ProcessingError(`Azure Document Intelligence analysis failed (${code}).`);
        }
      }

      throw new ProcessingError('Azure Document Intelligence analysis timed out.');
    } catch (err) {
      const error =
        err instanceof ProcessingError
          ? err
          : new ProcessingError('Azure Document Intelligence OCR request failed.');
      logger.error(
        {
          err: err instanceof Error ? { name: err.name, message: err.message } : undefined,
          documentId: context.documentId,
          attemptNumber: context.attemptNumber,
        },
        'Azure Document Intelligence OCR failed',
      );
      telemetry.trackException(error, {
        category: 'ocr_failure',
        documentId: context.documentId,
        attemptNumber: String(context.attemptNumber),
      });
      throw error;
    }
  };

  private runOpenAiExtraction = async (
    ocrText: string,
    context: DocumentProcessingContext,
  ): Promise<ValidatedOpenAiExtraction> => {
    const startedAt = Date.now();
    try {
      const accessToken = await this.getAccessToken();
      const chatUrl = `${this.openAiEndpoint}/openai/deployments/${encodeURIComponent(this.openAiDeploymentName)}/chat/completions?api-version=${encodeURIComponent(this.openAiApiVersion)}`;

      // Bound document text length to prevent token limit errors on oversized PDFs
      const boundedText = ocrText.slice(0, 60_000);

      const response = await fetch(chatUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          temperature: 0,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: clinicalExtractionSystemPrompt },
            {
              role: 'user',
              content: `Extract structured clinical measurements (age, Blood Pressure candidates, HbA1c candidates) from the following clinical document text:\n\n${boundedText}`,
            },
          ],
        }),
        signal: AbortSignal.timeout(45_000),
      });

      if (!response.ok) {
        throw new ProcessingError(`Azure OpenAI request failed with HTTP ${response.status}.`);
      }

      const payload = (await response.json()) as OpenAiChatResponse;
      const content = payload.choices?.[0]?.message?.content;

      if (!content) {
        throw new ProcessingError('Azure OpenAI returned an empty extraction response.');
      }

      let parsedJson: unknown;
      try {
        parsedJson = JSON.parse(content);
      } catch {
        throw new ProcessingError('Azure OpenAI returned invalid JSON content.');
      }

      const { error, value } = openAiExtractionSchema.validate(parsedJson, {
        abortEarly: false,
        convert: true,
        stripUnknown: true,
      });

      if (error) {
        throw new ProcessingError(
          `Azure OpenAI response failed schema validation: ${error.details.map((d) => d.message).join('; ')}`,
        );
      }

      logger.info(
        {
          documentId: context.documentId,
          attemptNumber: context.attemptNumber,
          bpCandidateCount: value.bpCandidates.length,
          hba1cCandidateCount: value.hba1cCandidates.length,
          durationMs: Date.now() - startedAt,
        },
        'Azure OpenAI structured extraction completed',
      );

      return value;
    } catch (err) {
      const error =
        err instanceof ProcessingError
          ? err
          : new ProcessingError('Azure OpenAI clinical extraction failed.');
      logger.error(
        {
          err: err instanceof Error ? { name: err.name, message: err.message } : undefined,
          documentId: context.documentId,
          attemptNumber: context.attemptNumber,
        },
        'Azure OpenAI clinical extraction failed',
      );
      telemetry.trackException(error, {
        category: 'openai_failure',
        documentId: context.documentId,
        attemptNumber: String(context.attemptNumber),
      });
      throw error;
    }
  };

  public extract = async (
    fileBuffer: Buffer,
    context: DocumentProcessingContext,
  ): Promise<RawDocumentExtraction> => {
    const inspection = inspectPdfBuffer(fileBuffer);
    if (!inspection.isValidPdfHeader) {
      throw new ProcessingError('Uploaded file does not have a valid PDF header.');
    }

    const ocr = await this.runDocumentIntelligenceOcr(fileBuffer, context);

    const documentSourceType = inspection.hasSelectableText
      ? inspection.hasEmbeddedImageMarkers
        ? documentSourceTypes.hybrid
        : documentSourceTypes.selectableText
      : documentSourceTypes.scannedImage;

    if (!ocr.text || ocr.text.length < 5) {
      return {
        documentSourceType,
        documentType: documentTypes.unknown,
        processorProvider: this.getProviderName(),
        isMock: false,
        patientAge: null,
        bpCandidates: [],
        hba1cCandidates: [],
        modelConfidence: ocr.ocrConfidence !== null ? Math.min(ocr.ocrConfidence, 0.35) : 0.3,
        warnings: ['Azure Document Intelligence OCR extracted insufficient readable text.'],
      };
    }

    const extracted = await this.runOpenAiExtraction(ocr.text, context);

    const combinedConfidence =
      extracted.modelConfidence !== null && ocr.ocrConfidence !== null
        ? Math.round((extracted.modelConfidence * 0.65 + ocr.ocrConfidence * 0.35) * 1000) / 1000
        : (extracted.modelConfidence ?? ocr.ocrConfidence);

    return {
      documentSourceType,
      documentType: extracted.documentType,
      processorProvider: this.getProviderName(),
      isMock: false,
      patientAge:
        extracted.patientAge !== null && Number.isFinite(extracted.patientAge)
          ? Math.round(extracted.patientAge)
          : null,
      bpCandidates: extracted.bpCandidates.map((candidate) => ({
        ...candidate,
        measurementDate: candidate.measurementDate || null,
      })),
      hba1cCandidates: extracted.hba1cCandidates.map((candidate) => ({
        ...candidate,
        measurementDate: candidate.measurementDate || null,
      })),
      modelConfidence: combinedConfidence,
      warnings: extracted.warnings,
    };
  };
}
