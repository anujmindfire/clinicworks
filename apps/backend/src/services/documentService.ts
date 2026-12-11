import crypto from 'node:crypto';
import {
  processingStatus,
  sanitizeFilename,
  type DocumentsListData,
  type DocumentWithDetails,
  type IDocumentProcessor,
  type IDocumentRepository,
  type IStorageService,
  type IWorkflowDispatcher,
  type ListDocumentsQuery,
  type UploadDocumentPayload,
} from '@clinicworks/shared';
import { evaluateClinicalExtraction } from '@clinicworks/shared/clinical';
import { logger } from '@clinicworks/shared/config';
import { ConfigurationError, NotFoundError } from '@clinicworks/shared/utils';
import { recordDocumentOutcomeTelemetry } from '../telemetry/azureMonitor';

export interface DocumentServiceOptions {
  workflowDispatcher?: IWorkflowDispatcher;
  processingMode?: 'inline' | 'logic_app';
}

export class DocumentService {
  private readonly repository: IDocumentRepository;
  private readonly storage: IStorageService;
  private readonly processor: IDocumentProcessor;
  private readonly workflowDispatcher?: IWorkflowDispatcher;
  private readonly processingMode: 'inline' | 'logic_app';

  constructor(
    repository: IDocumentRepository,
    storage: IStorageService,
    processor: IDocumentProcessor,
    options: DocumentServiceOptions = {},
  ) {
    this.repository = repository;
    this.storage = storage;
    this.processor = processor;
    this.workflowDispatcher = options.workflowDispatcher;
    this.processingMode = options.processingMode ?? 'inline';
  }

  public uploadAndProcess = async (payload: UploadDocumentPayload): Promise<DocumentWithDetails> => {
    const documentId = crypto.randomUUID();
    const safeFilename = sanitizeFilename(payload.originalFilename);

    const stored = await this.storage.saveFile(payload.buffer, {
      documentId,
      originalFilename: safeFilename,
      contentType: payload.contentType,
    });

    await this.repository.createDocument({
      id: documentId,
      originalFilename: safeFilename,
      filePath: stored.filePath,
      contentType: payload.contentType,
      fileSize: stored.size,
      processedBy: payload.processedBy ?? 'User',
      processingStatus: processingStatus.pending,
    });

    logger.info(
      {
        documentId,
        fileSize: stored.size,
        storageProvider: this.storage.getProviderName(),
        processingMode: this.processingMode,
      },
      'Stored clinical PDF document; starting initial processing attempt',
    );

    const { document, attempt } = await this.repository.beginProcessingAttempt(documentId, {
      allowPending: true,
      processedBy: payload.processedBy,
    });

    if (this.processingMode === 'logic_app') {
      return this.dispatchAsyncProcessing(document.id, attempt.id, attempt.attemptNumber, 'upload');
    }

    return this.completeProcessingAttempt(
      document.id,
      attempt.id,
      attempt.attemptNumber,
      document.originalFilename,
      'upload',
      async () => payload.buffer,
    );
  };

  public retryDocument = async (
    documentId: string,
    processedBy?: string,
  ): Promise<DocumentWithDetails> => {
    // Atomically lock the document row (SELECT ... FOR UPDATE), verify retryable status,
    // mark as PROCESSING, and allocate the next attempt_number in a single transaction.
    // The original PDF in storage is reused without re-uploading.
    const { document, attempt } = await this.repository.beginProcessingAttempt(documentId, {
      allowPending: false,
      processedBy,
    });

    logger.info(
      {
        documentId,
        attemptId: attempt.id,
        attemptNumber: attempt.attemptNumber,
        processingMode: this.processingMode,
      },
      'Retrying clinical document processing using original stored file',
    );

    if (this.processingMode === 'logic_app') {
      return this.dispatchAsyncProcessing(document.id, attempt.id, attempt.attemptNumber, 'retry');
    }

    return this.completeProcessingAttempt(
      document.id,
      attempt.id,
      attempt.attemptNumber,
      document.originalFilename,
      'retry',
      () => this.storage.getFile(document.filePath),
    );
  };

  public listDocuments = async (query: ListDocumentsQuery): Promise<DocumentsListData> =>
    this.repository.listDocuments(query);

  public getDocumentById = async (documentId: string): Promise<DocumentWithDetails> => {
    const doc = await this.repository.findByIdWithDetails(documentId);
    if (!doc) {
      throw new NotFoundError(`Document ${documentId} not found`);
    }
    return doc;
  };

  private dispatchAsyncProcessing = async (
    documentId: string,
    attemptId: string,
    attemptNumber: number,
    triggerType: 'upload' | 'retry',
  ): Promise<DocumentWithDetails> => {
    if (!this.workflowDispatcher) {
      const configError = new ConfigurationError(
        'PROCESSING_MODE is set to logic_app, but Logic App workflow dispatcher is not configured.',
      );
      await this.repository.failAttempt(documentId, attemptId, configError.message);
      recordDocumentOutcomeTelemetry({
        documentId,
        attemptId,
        attemptNumber,
        status: processingStatus.failed,
        processingMode: 'logic_app',
        triggerType,
        errorCode: 'LOGIC_APP_NOT_CONFIGURED',
      });
      throw configError;
    }

    try {
      await this.workflowDispatcher.dispatch({
        documentId,
        attemptId,
        attemptNumber,
        triggerType,
      });

      const current = await this.repository.findByIdWithDetails(documentId);
      if (!current) {
        throw new NotFoundError(`Document ${documentId} not found after workflow dispatch`);
      }

      recordDocumentOutcomeTelemetry({
        documentId,
        attemptId,
        attemptNumber,
        status: current.processingStatus,
        processingMode: 'logic_app',
        triggerType,
      });

      return current;
    } catch (err) {
      const safeErrorMessage =
        err instanceof Error
          ? err.message
          : 'Failed to dispatch document to Azure Logic App workflow.';

      recordDocumentOutcomeTelemetry({
        documentId,
        attemptId,
        attemptNumber,
        status: processingStatus.failed,
        processingMode: 'logic_app',
        triggerType,
        errorCode: 'LOGIC_APP_DISPATCH_FAILED',
      });

      return this.repository.failAttempt(documentId, attemptId, safeErrorMessage);
    }
  };

  private completeProcessingAttempt = async (
    documentId: string,
    attemptId: string,
    attemptNumber: number,
    originalFilename: string,
    triggerType: 'upload' | 'retry',
    loadFileBuffer: () => Promise<Buffer>,
  ): Promise<DocumentWithDetails> => {
    try {
      const fileBuffer = await loadFileBuffer();

      const rawExtraction = await this.processor.extract(fileBuffer, {
        documentId,
        originalFilename,
        attemptNumber,
      });

      const evaluation = evaluateClinicalExtraction(rawExtraction);

      const updated = await this.repository.completeAttemptWithResult(
        documentId,
        attemptId,
        {
          documentId,
          patientAge: evaluation.patientAge,
          systolic: evaluation.bloodPressure?.systolic ?? null,
          diastolic: evaluation.bloodPressure?.diastolic ?? null,
          bpMeasurementDate: evaluation.bloodPressure?.measurementDate ?? null,
          hba1cValue: evaluation.hba1c?.value ?? null,
          hba1cMeasurementDate: evaluation.hba1c?.measurementDate ?? null,
          hba1cClassification: evaluation.hba1c?.classification ?? null,
          extractionMetadata: evaluation.metadata,
        },
        {
          documentType: evaluation.documentType,
          status: evaluation.processingStatus,
          confidenceScore: evaluation.confidenceScore,
          errorMessage: null,
        },
      );

      logger.info(
        {
          documentId,
          attemptId,
          attemptNumber,
          status: evaluation.processingStatus,
          confidenceScore: evaluation.confidenceScore,
          isMock: evaluation.metadata.isMockProcessed,
        },
        'Completed clinical document processing attempt',
      );

      recordDocumentOutcomeTelemetry({
        documentId,
        attemptId,
        attemptNumber,
        status: evaluation.processingStatus,
        processingMode: 'inline',
        triggerType,
      });

      return updated;
    } catch (err) {
      const safeErrorMessage =
        err instanceof Error ? err.message : 'Document processing failed unexpectedly.';

      recordDocumentOutcomeTelemetry({
        documentId,
        attemptId,
        attemptNumber,
        status: processingStatus.failed,
        processingMode: 'inline',
        triggerType,
        errorCode: 'INLINE_PROCESSING_FAILED',
      });

      logger.warn(
        {
          documentId,
          attemptId,
          attemptNumber,
          errorMessage: safeErrorMessage,
        },
        'Clinical document processing attempt failed',
      );

      return this.repository.failAttempt(documentId, attemptId, safeErrorMessage);
    }
  };
}
