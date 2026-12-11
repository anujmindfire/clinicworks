import crypto from 'node:crypto';
import { processingStatus } from '../constants/clinical';
import type {
  BeginProcessingAttemptResult,
  ClaimAttemptForExecutionResult,
  CompleteAttemptInput,
  CreateAttemptInput,
  CreateDocumentInput,
  DashboardSummaryData,
  DatabaseHealthStatus,
  DocumentRecord,
  DocumentsListData,
  DocumentSummaryItem,
  DocumentWithDetails,
  ExtractedResultRecord,
  IDocumentRepository,
  ListDocumentsQuery,
  ProcessingAttemptRecord,
  UpdateDocumentStatusInput,
  UpsertExtractedResultInput,
} from '../types/index';
import { ConflictError, NotFoundError } from '../utils/errors';

export class InMemoryDocumentRepository implements IDocumentRepository {
  private readonly documents = new Map<string, DocumentRecord>();
  private readonly extractedResults = new Map<string, ExtractedResultRecord>();
  private readonly attempts = new Map<string, ProcessingAttemptRecord[]>();

  public createDocument = async (input: CreateDocumentInput): Promise<DocumentRecord> => {
    const now = new Date().toISOString();
    const record: DocumentRecord = {
      id: input.id,
      originalFilename: input.originalFilename,
      filePath: input.filePath,
      contentType: input.contentType,
      fileSize: input.fileSize,
      documentType: null,
      processedBy: input.processedBy?.trim() || 'User',
      dateProcessed: null,
      processingStatus: input.processingStatus,
      confidenceScore: null,
      errorMessage: null,
      createdAt: now,
      updatedAt: now,
    };
    this.documents.set(record.id, record);
    this.attempts.set(record.id, []);
    return { ...record };
  };

  public updateDocumentStatus = async (
    id: string,
    input: UpdateDocumentStatusInput,
  ): Promise<DocumentRecord> => {
    const existing = this.documents.get(id);
    if (!existing) {
      throw new NotFoundError(`Document ${id} not found`);
    }
    const updated: DocumentRecord = {
      ...existing,
      ...(input.documentType !== undefined ? { documentType: input.documentType } : {}),
      ...(input.dateProcessed !== undefined ? { dateProcessed: input.dateProcessed } : {}),
      processingStatus: input.processingStatus,
      confidenceScore: input.confidenceScore,
      errorMessage: input.errorMessage,
      updatedAt: new Date().toISOString(),
    };
    this.documents.set(id, updated);
    return { ...updated };
  };

  public upsertExtractedResult = async (
    input: UpsertExtractedResultInput,
  ): Promise<ExtractedResultRecord> => {
    const existing = this.extractedResults.get(input.documentId);
    const record: ExtractedResultRecord = {
      id: existing?.id ?? crypto.randomUUID(),
      documentId: input.documentId,
      patientAge: input.patientAge,
      systolic: input.systolic,
      diastolic: input.diastolic,
      bpMeasurementDate: input.bpMeasurementDate,
      hba1cValue: input.hba1cValue,
      hba1cMeasurementDate: input.hba1cMeasurementDate,
      hba1cClassification: input.hba1cClassification,
      extractionMetadata: input.extractionMetadata,
      createdAt: new Date().toISOString(),
    };
    this.extractedResults.set(input.documentId, record);
    return { ...record };
  };

  public createAttempt = async (input: CreateAttemptInput): Promise<ProcessingAttemptRecord> => {
    const record: ProcessingAttemptRecord = {
      id: crypto.randomUUID(),
      documentId: input.documentId,
      attemptNumber: input.attemptNumber,
      status: input.status,
      confidenceScore: null,
      errorMessage: null,
      startedAt: new Date().toISOString(),
      completedAt: null,
    };
    const list = this.attempts.get(input.documentId) ?? [];
    list.push(record);
    this.attempts.set(input.documentId, list);
    return { ...record };
  };

  public completeAttempt = async (
    attemptId: string,
    input: CompleteAttemptInput,
  ): Promise<ProcessingAttemptRecord> => {
    for (const [docId, list] of this.attempts.entries()) {
      const idx = list.findIndex((a) => a.id === attemptId);
      if (idx !== -1) {
        const updated: ProcessingAttemptRecord = {
          ...list[idx],
          status: input.status,
          confidenceScore: input.confidenceScore,
          errorMessage: input.errorMessage,
          completedAt: new Date().toISOString(),
        };
        list[idx] = updated;
        this.attempts.set(docId, list);
        return { ...updated };
      }
    }
    throw new NotFoundError(`Processing attempt ${attemptId} not found`);
  };

  public getNextAttemptNumber = async (documentId: string): Promise<number> => {
    const list = this.attempts.get(documentId) ?? [];
    if (list.length === 0) return 1;
    return Math.max(...list.map((a) => a.attemptNumber)) + 1;
  };

  public beginProcessingAttempt = async (
    documentId: string,
    options: { allowPending?: boolean; processedBy?: string } = {},
  ): Promise<BeginProcessingAttemptResult> => {
    const existing = this.documents.get(documentId);
    if (!existing) {
      throw new NotFoundError(`Document ${documentId} not found`);
    }

    if (existing.processingStatus === processingStatus.processing) {
      throw new ConflictError('Document is currently being processed.');
    }

    if (!options.allowPending && existing.processingStatus === processingStatus.pending) {
      throw new ConflictError('Document initial processing has not completed yet.');
    }

    const list = this.attempts.get(documentId) ?? [];
    const attemptNumber = list.length === 0 ? 1 : Math.max(...list.map((a) => a.attemptNumber)) + 1;
    const now = new Date().toISOString();

    const updatedDoc: DocumentRecord = {
      ...existing,
      ...(options.processedBy ? { processedBy: options.processedBy.trim() || 'User' } : {}),
      processingStatus: processingStatus.processing,
      confidenceScore: null,
      errorMessage: null,
      updatedAt: now,
    };
    this.documents.set(documentId, updatedDoc);

    const attempt: ProcessingAttemptRecord = {
      id: crypto.randomUUID(),
      documentId,
      attemptNumber,
      status: processingStatus.processing,
      confidenceScore: null,
      errorMessage: null,
      startedAt: now,
      completedAt: null,
    };
    list.push(attempt);
    this.attempts.set(documentId, list);

    return {
      document: { ...updatedDoc },
      attempt: { ...attempt },
    };
  };

  public claimAttemptForExecution = async (
    documentId: string,
    attemptId: string,
  ): Promise<ClaimAttemptForExecutionResult> => {
    const doc = this.documents.get(documentId);
    if (!doc) {
      throw new NotFoundError(`Document ${documentId} not found`);
    }

    const list = this.attempts.get(documentId) ?? [];
    const attempt = list.find((item) => item.id === attemptId);
    if (!attempt) {
      throw new NotFoundError(
        `Processing attempt ${attemptId} not found for document ${documentId}`,
      );
    }

    if (attempt.completedAt !== null) {
      return {
        alreadyCompleted: true,
        document: { ...doc },
        attempt: { ...attempt },
      };
    }

    const maxAttempt = Math.max(...list.map((item) => item.attemptNumber));
    if (attempt.attemptNumber < maxAttempt) {
      throw new ConflictError(
        `Processing attempt #${attempt.attemptNumber} is superseded by attempt #${maxAttempt}.`,
      );
    }

    return {
      alreadyCompleted: false,
      document: { ...doc },
      attempt: { ...attempt },
    };
  };

  public completeAttemptWithResult = async (
    documentId: string,
    attemptId: string,
    result: UpsertExtractedResultInput,
    completion: CompleteAttemptInput,
  ): Promise<DocumentWithDetails> => {
    const processedAt = new Date().toISOString();
    await this.upsertExtractedResult(result);
    await this.completeAttempt(attemptId, completion);
    await this.updateDocumentStatus(documentId, {
      ...(completion.documentType !== undefined ? { documentType: completion.documentType } : {}),
      dateProcessed: processedAt,
      processingStatus: completion.status,
      confidenceScore: completion.confidenceScore,
      errorMessage: completion.errorMessage,
    });
    const updated = await this.findByIdWithDetails(documentId);
    if (!updated) {
      throw new NotFoundError(`Document ${documentId} not found after completing attempt`);
    }
    return updated;
  };

  public failAttempt = async (
    documentId: string,
    attemptId: string,
    errorMessage: string,
  ): Promise<DocumentWithDetails> => {
    const processedAt = new Date().toISOString();
    await this.completeAttempt(attemptId, {
      status: processingStatus.failed,
      confidenceScore: null,
      errorMessage,
    });
    await this.updateDocumentStatus(documentId, {
      dateProcessed: processedAt,
      processingStatus: processingStatus.failed,
      confidenceScore: null,
      errorMessage,
    });
    const updated = await this.findByIdWithDetails(documentId);
    if (!updated) {
      throw new NotFoundError(`Document ${documentId} not found after failing attempt`);
    }
    return updated;
  };

  public findByIdWithDetails = async (id: string): Promise<DocumentWithDetails | null> => {
    const doc = this.documents.get(id);
    if (!doc) return null;
    const extracted = this.extractedResults.get(id) ?? null;
    const attemptsList = [...(this.attempts.get(id) ?? [])].sort(
      (a, b) => b.attemptNumber - a.attemptNumber,
    );

    return {
      ...doc,
      extractedResult: extracted ? { ...extracted } : null,
      processingAttempts: attemptsList.map((a) => ({ ...a })),
    };
  };

  public listDocuments = async (query: ListDocumentsQuery): Promise<DocumentsListData> => {
    let docs = Array.from(this.documents.values());

    if (query.status && query.status !== 'ALL') {
      docs = docs.filter((d) => d.processingStatus === query.status);
    }

    if (query.search && query.search.trim().length > 0) {
      const needle = query.search.trim().toLowerCase();
      docs = docs.filter((d) => d.originalFilename.toLowerCase().includes(needle));
    }

    docs.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const total = docs.length;
    const start = (query.page - 1) * query.limit;
    const sliced = docs.slice(start, start + query.limit);

    const items: DocumentSummaryItem[] = sliced.map((doc) => ({
      ...doc,
      extractedResult: this.extractedResults.get(doc.id) ?? null,
      attemptCount: (this.attempts.get(doc.id) ?? []).length,
    }));

    return {
      items,
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: total === 0 ? 1 : Math.ceil(total / query.limit),
      },
    };
  };

  public getDashboardSummary = async (processorInfo: {
    provider: string;
    isMock: boolean;
  }): Promise<DashboardSummaryData> => {
    const docs = Array.from(this.documents.values());

    const statusCounts = {
      success: 0,
      needsReview: 0,
      failed: 0,
      pending: 0,
      processing: 0,
    };

    const confidenceValues: number[] = [];
    const hba1cClassificationCounts = {
      diabetes: 0,
      prediabetes: 0,
      normal: 0,
      unclassified: 0,
    };

    for (const doc of docs) {
      if (doc.processingStatus === 'SUCCESS') statusCounts.success += 1;
      else if (doc.processingStatus === 'NEEDS_REVIEW') statusCounts.needsReview += 1;
      else if (doc.processingStatus === 'FAILED') statusCounts.failed += 1;
      else if (doc.processingStatus === 'PENDING') statusCounts.pending += 1;
      else if (doc.processingStatus === 'PROCESSING') statusCounts.processing += 1;

      if (doc.confidenceScore !== null) {
        confidenceValues.push(doc.confidenceScore);
      }

      const er = this.extractedResults.get(doc.id);
      if (er?.hba1cClassification === 'Diabetes') hba1cClassificationCounts.diabetes += 1;
      else if (er?.hba1cClassification === 'Prediabetes')
        hba1cClassificationCounts.prediabetes += 1;
      else if (er?.hba1cClassification === 'Normal') hba1cClassificationCounts.normal += 1;
      else hba1cClassificationCounts.unclassified += 1;
    }

    const totalProcessingAttempts = Array.from(this.attempts.values()).reduce(
      (sum, list) => sum + list.length,
      0,
    );

    const averageConfidence =
      confidenceValues.length > 0
        ? Math.round(
          (confidenceValues.reduce((a, b) => a + b, 0) / confidenceValues.length) * 1000,
        ) / 1000
        : null;

    const recent = await this.listDocuments({ status: 'ALL', page: 1, limit: 5 });

    return {
      totalDocuments: docs.length,
      statusCounts,
      averageConfidence,
      hba1cClassificationCounts,
      totalProcessingAttempts,
      recentDocuments: recent.items,
      processorInfo,
    };
  };

  public checkHealth = async (): Promise<DatabaseHealthStatus> => ({
    status: 'in_memory',
    latencyMs: 0,
  });
}
