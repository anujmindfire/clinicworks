import { Op, fn, col, type Sequelize, type WhereOptions } from 'sequelize';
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
import type {
  ClinicWorksModels,
  DocumentModel,
  ExtractResultModel,
  ProcessingAttemptModel,
} from '../models';
import { checkDatabaseHealth } from '../database/connection';
import { ConflictError, NotFoundError } from '../utils/errors';

const toIsoString = (value: Date | string): string =>
  value instanceof Date ? value.toISOString() : new Date(value).toISOString();

const toNullableDateOnly = (value: Date | string | null | undefined): string | null => {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value).slice(0, 10);
};

const toNullableNumber = (value: string | number | null | undefined): number | null => {
  if (value === null || value === undefined) return null;
  const parsed = Number(value);
  return Number.isNaN(parsed) ? null : parsed;
};

const mapDocumentModel = (row: DocumentModel): DocumentRecord => ({
  id: row.id,
  originalFilename: row.originalFilename,
  filePath: row.filePath,
  contentType: row.contentType,
  fileSize: Number(row.fileSize),
  documentType: row.documentType ?? null,
  processedBy: row.processedBy || 'User',
  dateProcessed: row.dateProcessed ? toIsoString(row.dateProcessed) : null,
  processingStatus: row.processingStatus,
  confidenceScore: toNullableNumber(row.confidenceScore),
  errorMessage: row.errorMessage,
  createdAt: toIsoString(row.createdAt),
  updatedAt: toIsoString(row.updatedAt),
});

const mapExtractResultModel = (row: ExtractResultModel): ExtractedResultRecord => ({
  id: row.id,
  documentId: row.documentId,
  patientAge: row.patientAge,
  systolic: row.systolic,
  diastolic: row.diastolic,
  bpMeasurementDate: toNullableDateOnly(row.bpMeasurementDate),
  hba1cValue: toNullableNumber(row.hba1cValue),
  hba1cMeasurementDate: toNullableDateOnly(row.hba1cMeasurementDate),
  hba1cClassification: row.hba1cClassification,
  extractionMetadata: row.extractionMetadata,
  createdAt: toIsoString(row.createdAt),
});

const mapAttemptModel = (row: ProcessingAttemptModel): ProcessingAttemptRecord => ({
  id: row.id,
  documentId: row.documentId,
  attemptNumber: Number(row.attemptNumber),
  status: row.status,
  confidenceScore: toNullableNumber(row.confidenceScore),
  errorMessage: row.errorMessage,
  startedAt: toIsoString(row.startedAt),
  completedAt: row.completedAt ? toIsoString(row.completedAt) : null,
});

export class PostgresDocumentRepository implements IDocumentRepository {
  private readonly sequelize: Sequelize;
  private readonly models: ClinicWorksModels;

  constructor(sequelize: Sequelize, models: ClinicWorksModels) {
    this.sequelize = sequelize;
    this.models = models;
  }

  public createDocument = async (input: CreateDocumentInput): Promise<DocumentRecord> => {
    const created = await this.models.Document.create({
      id: input.id,
      originalFilename: input.originalFilename,
      filePath: input.filePath,
      contentType: input.contentType,
      fileSize: input.fileSize,
      processedBy: input.processedBy?.trim() || 'User',
      processingStatus: input.processingStatus,
    });
    return mapDocumentModel(created);
  };

  public updateDocumentStatus = async (
    id: string,
    input: UpdateDocumentStatusInput,
  ): Promise<DocumentRecord> => {
    const doc = await this.models.Document.findByPk(id);
    if (!doc) {
      throw new NotFoundError(`Document ${id} not found`);
    }

    await doc.update({
      ...(input.documentType !== undefined ? { documentType: input.documentType } : {}),
      ...(input.dateProcessed !== undefined
        ? { dateProcessed: input.dateProcessed ? new Date(input.dateProcessed) : null }
        : {}),
      processingStatus: input.processingStatus,
      confidenceScore: input.confidenceScore,
      errorMessage: input.errorMessage,
    });

    return mapDocumentModel(doc);
  };

  public upsertExtractedResult = async (
    input: UpsertExtractedResultInput,
  ): Promise<ExtractedResultRecord> => {
    const [record] = await this.models.ExtractResult.upsert(
      {
        documentId: input.documentId,
        patientAge: input.patientAge,
        systolic: input.systolic,
        diastolic: input.diastolic,
        bpMeasurementDate: input.bpMeasurementDate,
        hba1cValue: input.hba1cValue,
        hba1cMeasurementDate: input.hba1cMeasurementDate,
        hba1cClassification: input.hba1cClassification,
        extractionMetadata: input.extractionMetadata,
      },
      {
        conflictFields: ['document_id' as unknown as 'documentId'],
        returning: true,
      },
    );

    return mapExtractResultModel(record);
  };

  public createAttempt = async (input: CreateAttemptInput): Promise<ProcessingAttemptRecord> => {
    const created = await this.models.ProcessingAttempt.create({
      documentId: input.documentId,
      attemptNumber: input.attemptNumber,
      status: input.status,
      startedAt: new Date(),
    });
    return mapAttemptModel(created);
  };

  public completeAttempt = async (
    attemptId: string,
    input: CompleteAttemptInput,
  ): Promise<ProcessingAttemptRecord> => {
    const attempt = await this.models.ProcessingAttempt.findByPk(attemptId);
    if (!attempt) {
      throw new NotFoundError(`Processing attempt ${attemptId} not found`);
    }

    await attempt.update({
      status: input.status,
      confidenceScore: input.confidenceScore,
      errorMessage: input.errorMessage,
      completedAt: new Date(),
    });

    return mapAttemptModel(attempt);
  };

  public getNextAttemptNumber = async (documentId: string): Promise<number> => {
    const maxAttempt = await this.models.ProcessingAttempt.max<
      number | null,
      ProcessingAttemptModel
    >('attemptNumber', { where: { documentId } });
    return (maxAttempt ?? 0) + 1;
  };

  public beginProcessingAttempt = async (
    documentId: string,
    options: { allowPending?: boolean; processedBy?: string } = {},
  ): Promise<BeginProcessingAttemptResult> =>
    this.sequelize.transaction(async (transaction) => {
      const doc = await this.models.Document.findByPk(documentId, {
        transaction,
        lock: transaction.LOCK.UPDATE,
      });

      if (!doc) {
        throw new NotFoundError(`Document ${documentId} not found`);
      }

      if (doc.processingStatus === processingStatus.processing) {
        throw new ConflictError('Document is currently being processed.');
      }

      if (!options.allowPending && doc.processingStatus === processingStatus.pending) {
        throw new ConflictError('Document initial processing has not completed yet.');
      }

      const maxAttempt = await this.models.ProcessingAttempt.max<
        number | null,
        ProcessingAttemptModel
      >('attemptNumber', {
        where: { documentId },
        transaction,
      });
      const attemptNumber = (maxAttempt ?? 0) + 1;

      await doc.update(
        {
          ...(options.processedBy ? { processedBy: options.processedBy.trim() || 'User' } : {}),
          processingStatus: processingStatus.processing,
          confidenceScore: null,
          errorMessage: null,
        },
        { transaction },
      );

      const attempt = await this.models.ProcessingAttempt.create(
        {
          documentId,
          attemptNumber,
          status: processingStatus.processing,
          startedAt: new Date(),
        },
        { transaction },
      );

      return {
        document: mapDocumentModel(doc),
        attempt: mapAttemptModel(attempt),
      };
    });

  public claimAttemptForExecution = async (
    documentId: string,
    attemptId: string,
  ): Promise<ClaimAttemptForExecutionResult> =>
    this.sequelize.transaction(async (transaction) => {
      const doc = await this.models.Document.findByPk(documentId, {
        transaction,
        lock: transaction.LOCK.UPDATE,
      });

      if (!doc) {
        throw new NotFoundError(`Document ${documentId} not found`);
      }

      const attempt = await this.models.ProcessingAttempt.findByPk(attemptId, {
        transaction,
        lock: transaction.LOCK.UPDATE,
      });

      if (!attempt || attempt.documentId !== documentId) {
        throw new NotFoundError(
          `Processing attempt ${attemptId} not found for document ${documentId}`,
        );
      }

      if (attempt.completedAt !== null) {
        return {
          alreadyCompleted: true,
          document: mapDocumentModel(doc),
          attempt: mapAttemptModel(attempt),
        };
      }

      const maxAttempt = await this.models.ProcessingAttempt.max<
        number | null,
        ProcessingAttemptModel
      >('attemptNumber', {
        where: { documentId },
        transaction,
      });

      if (maxAttempt !== null && attempt.attemptNumber < maxAttempt) {
        throw new ConflictError(
          `Processing attempt #${attempt.attemptNumber} is superseded by attempt #${maxAttempt}.`,
        );
      }

      if (doc.processingStatus !== processingStatus.processing) {
        await doc.update(
          {
            processingStatus: processingStatus.processing,
            confidenceScore: null,
            errorMessage: null,
          },
          { transaction },
        );
      }

      if (attempt.status !== processingStatus.processing) {
        await attempt.update({ status: processingStatus.processing }, { transaction });
      }

      return {
        alreadyCompleted: false,
        document: mapDocumentModel(doc),
        attempt: mapAttemptModel(attempt),
      };
    });

  public completeAttemptWithResult = async (
    documentId: string,
    attemptId: string,
    result: UpsertExtractedResultInput,
    completion: CompleteAttemptInput,
  ): Promise<DocumentWithDetails> => {
    await this.sequelize.transaction(async (transaction) => {
      const doc = await this.models.Document.findByPk(documentId, {
        transaction,
        lock: transaction.LOCK.UPDATE,
      });

      if (!doc) {
        throw new NotFoundError(`Document ${documentId} not found`);
      }

      const attempt = await this.models.ProcessingAttempt.findByPk(attemptId, {
        transaction,
        lock: transaction.LOCK.UPDATE,
      });

      if (!attempt || attempt.documentId !== documentId) {
        throw new NotFoundError(
          `Processing attempt ${attemptId} not found for document ${documentId}`,
        );
      }

      if (attempt.completedAt !== null) {
        return;
      }

      await this.models.ExtractResult.upsert(
        {
          documentId: result.documentId,
          patientAge: result.patientAge,
          systolic: result.systolic,
          diastolic: result.diastolic,
          bpMeasurementDate: result.bpMeasurementDate,
          hba1cValue: result.hba1cValue,
          hba1cMeasurementDate: result.hba1cMeasurementDate,
          hba1cClassification: result.hba1cClassification,
          extractionMetadata: result.extractionMetadata,
        },
        {
          conflictFields: ['document_id' as unknown as 'documentId'],
          transaction,
        },
      );

      const processedAt = new Date();

      await attempt.update(
        {
          status: completion.status,
          confidenceScore: completion.confidenceScore,
          errorMessage: completion.errorMessage,
          completedAt: processedAt,
        },
        { transaction },
      );

      await doc.update(
        {
          ...(completion.documentType !== undefined ? { documentType: completion.documentType } : {}),
          dateProcessed: processedAt,
          processingStatus: completion.status,
          confidenceScore: completion.confidenceScore,
          errorMessage: completion.errorMessage,
        },
        { transaction },
      );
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
    await this.sequelize.transaction(async (transaction) => {
      const doc = await this.models.Document.findByPk(documentId, {
        transaction,
        lock: transaction.LOCK.UPDATE,
      });

      if (!doc) {
        throw new NotFoundError(`Document ${documentId} not found`);
      }

      const attempt = await this.models.ProcessingAttempt.findByPk(attemptId, {
        transaction,
        lock: transaction.LOCK.UPDATE,
      });

      if (!attempt || attempt.documentId !== documentId) {
        throw new NotFoundError(
          `Processing attempt ${attemptId} not found for document ${documentId}`,
        );
      }

      if (attempt.completedAt !== null) {
        return;
      }

      const processedAt = new Date();

      await attempt.update(
        {
          status: processingStatus.failed,
          confidenceScore: null,
          errorMessage,
          completedAt: processedAt,
        },
        { transaction },
      );

      await doc.update(
        {
          dateProcessed: processedAt,
          processingStatus: processingStatus.failed,
          confidenceScore: null,
          errorMessage,
        },
        { transaction },
      );
    });

    const updated = await this.findByIdWithDetails(documentId);
    if (!updated) {
      throw new NotFoundError(`Document ${documentId} not found after failing attempt`);
    }
    return updated;
  };

  public findByIdWithDetails = async (id: string): Promise<DocumentWithDetails | null> => {
    const doc = await this.models.Document.findByPk(id, {
      include: [
        { model: this.models.ExtractResult, as: 'extractedResult' },
        { model: this.models.ProcessingAttempt, as: 'processingAttempts' },
      ],
      order: [
        [
          { model: this.models.ProcessingAttempt, as: 'processingAttempts' },
          'attemptNumber',
          'DESC',
        ],
      ],
    });

    if (!doc) return null;

    return {
      ...mapDocumentModel(doc),
      extractedResult: doc.extractedResult ? mapExtractResultModel(doc.extractedResult) : null,
      processingAttempts: (doc.processingAttempts ?? []).map(mapAttemptModel),
    };
  };

  public listDocuments = async (query: ListDocumentsQuery): Promise<DocumentsListData> => {
    const where: WhereOptions = {};

    if (query.status && query.status !== 'ALL') {
      where.processingStatus = query.status;
    }

    if (query.search && query.search.trim().length > 0) {
      where.originalFilename = { [Op.iLike]: `%${query.search.trim()}%` };
    }

    const offset = (query.page - 1) * query.limit;

    const { count, rows } = await this.models.Document.findAndCountAll({
      where,
      include: [
        { model: this.models.ExtractResult, as: 'extractedResult' },
        {
          model: this.models.ProcessingAttempt,
          as: 'processingAttempts',
          attributes: ['id'],
        },
      ],
      order: [['createdAt', 'DESC']],
      limit: query.limit,
      offset,
      distinct: true,
    });

    const items: DocumentSummaryItem[] = rows.map((row) => ({
      ...mapDocumentModel(row),
      extractedResult: row.extractedResult ? mapExtractResultModel(row.extractedResult) : null,
      attemptCount: row.processingAttempts?.length ?? 0,
    }));

    return {
      items,
      pagination: {
        page: query.page,
        limit: query.limit,
        total: count,
        totalPages: count === 0 ? 1 : Math.ceil(count / query.limit),
      },
    };
  };

  public getDashboardSummary = async (processorInfo: {
    provider: string;
    isMock: boolean;
  }): Promise<DashboardSummaryData> => {
    const [totalDocuments, statusGroups, avgRow, hba1cGroups, totalProcessingAttempts, recent] =
      await Promise.all([
        this.models.Document.count(),
        this.models.Document.findAll({
          attributes: ['processingStatus', [fn('COUNT', col('id')), 'count']],
          group: ['processingStatus'],
          raw: true,
        }) as unknown as Promise<Array<{ processingStatus: string; count: string }>>,
        this.models.Document.findOne({
          attributes: [[fn('AVG', col('confidence_score')), 'avgConfidence']],
          raw: true,
        }) as unknown as Promise<{ avgConfidence: string | null } | null>,
        this.models.ExtractResult.findAll({
          attributes: ['hba1cClassification', [fn('COUNT', col('id')), 'count']],
          group: ['hba1cClassification'],
          raw: true,
        }) as unknown as Promise<Array<{ hba1cClassification: string | null; count: string }>>,
        this.models.ProcessingAttempt.count(),
        this.listDocuments({ status: 'ALL', page: 1, limit: 5 }),
      ]);

    const statusCounts = {
      success: 0,
      needsReview: 0,
      failed: 0,
      pending: 0,
      processing: 0,
    };

    for (const row of statusGroups) {
      const countValue = Number(row.count);
      if (row.processingStatus === 'SUCCESS') statusCounts.success = countValue;
      else if (row.processingStatus === 'NEEDS_REVIEW') statusCounts.needsReview = countValue;
      else if (row.processingStatus === 'FAILED') statusCounts.failed = countValue;
      else if (row.processingStatus === 'PENDING') statusCounts.pending = countValue;
      else if (row.processingStatus === 'PROCESSING') statusCounts.processing = countValue;
    }

    const hba1cClassificationCounts = {
      diabetes: 0,
      prediabetes: 0,
      normal: 0,
      unclassified: 0,
    };

    let classifiedTotal = 0;
    for (const row of hba1cGroups) {
      const countValue = Number(row.count);
      if (row.hba1cClassification === 'Diabetes') {
        hba1cClassificationCounts.diabetes = countValue;
        classifiedTotal += countValue;
      } else if (row.hba1cClassification === 'Prediabetes') {
        hba1cClassificationCounts.prediabetes = countValue;
        classifiedTotal += countValue;
      } else if (row.hba1cClassification === 'Normal') {
        hba1cClassificationCounts.normal = countValue;
        classifiedTotal += countValue;
      }
    }
    hba1cClassificationCounts.unclassified = Math.max(0, totalDocuments - classifiedTotal);

    const avgConfidence =
      avgRow?.avgConfidence !== null && avgRow?.avgConfidence !== undefined
        ? Math.round(Number(avgRow.avgConfidence) * 1000) / 1000
        : null;

    return {
      totalDocuments,
      statusCounts,
      averageConfidence: avgConfidence,
      hba1cClassificationCounts,
      totalProcessingAttempts,
      recentDocuments: recent.items,
      processorInfo,
    };
  };

  public checkHealth = async (): Promise<DatabaseHealthStatus> =>
    checkDatabaseHealth(this.sequelize);
}
