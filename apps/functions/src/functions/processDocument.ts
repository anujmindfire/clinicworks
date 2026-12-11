import { app, type HttpRequest, type HttpResponseInit, type InvocationContext } from '@azure/functions';
import Joi from 'joi';
import { evaluateClinicalExtraction } from '@clinicworks/shared/clinical';
import { logger } from '@clinicworks/shared/config';
import { telemetry } from '@clinicworks/shared/telemetry';
import { AppError, ConflictError, NotFoundError } from '@clinicworks/shared/utils';
import { getFunctionRuntime } from '../runtime';

interface ProcessDocumentRequestBody {
  documentId: string;
  attemptId: string;
}

const requestBodySchema = Joi.object<ProcessDocumentRequestBody>({
  documentId: Joi.string().uuid({ version: 'uuidv4' }).required(),
  attemptId: Joi.string().uuid({ version: 'uuidv4' }).required(),
}).unknown(true);

const processDocumentHandler = async (
  request: HttpRequest,
  context: InvocationContext,
): Promise<HttpResponseInit> => {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return {
      status: 400,
      jsonBody: {
        success: false,
        error: {
          code: 'INVALID_JSON',
          message: 'Request body must be valid JSON containing documentId and attemptId.',
        },
      },
    };
  }

  const { error: validationError, value } = requestBodySchema.validate(rawBody, {
    abortEarly: false,
    convert: true,
  });

  if (validationError) {
    return {
      status: 400,
      jsonBody: {
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid document processing payload.',
          details: validationError.details.map((d) => ({
            field: d.path.join('.'),
            message: d.message,
          })),
        },
      },
    };
  }

  const { documentId, attemptId } = value;
  const startedAt = Date.now();
  const runtime = getFunctionRuntime();

  let claimed;
  try {
    claimed = await runtime.repository.claimAttemptForExecution(documentId, attemptId);
  } catch (err) {
    if (err instanceof NotFoundError) {
      return {
        status: 404,
        jsonBody: {
          success: false,
          error: { code: err.code, message: err.message },
        },
      };
    }
    if (err instanceof ConflictError) {
      return {
        status: 409,
        jsonBody: {
          success: false,
          error: { code: err.code, message: err.message },
        },
      };
    }

    const dbError = err instanceof Error ? err : new Error('Failed to claim processing attempt');
    context.error('Failed to claim processing attempt in PostgreSQL', {
      documentId,
      attemptId,
      errorName: dbError.name,
    });
    telemetry.trackException(dbError, {
      category: 'database_connectivity_failure',
      documentId,
      attemptId,
    });

    return {
      status: 500,
      jsonBody: {
        success: false,
        error: {
          code: 'DATABASE_ERROR',
          message: 'Failed to claim processing attempt in PostgreSQL.',
        },
      },
    };
  }

  if (claimed.alreadyCompleted) {
    logger.info(
      {
        documentId,
        attemptId,
        attemptNumber: claimed.attempt.attemptNumber,
        status: claimed.attempt.status,
      },
      'Skipping duplicate invocation for already completed processing attempt',
    );
    return {
      status: 200,
      jsonBody: {
        success: true,
        data: {
          documentId,
          attemptId,
          attemptNumber: claimed.attempt.attemptNumber,
          status: claimed.attempt.status,
          alreadyProcessed: true,
        },
      },
    };
  }

  const { document, attempt } = claimed;

  try {
    const pdfBuffer = await runtime.storage.getFile(document.filePath);

    const rawExtraction = await runtime.processor.extract(pdfBuffer, {
      documentId: document.id,
      originalFilename: document.originalFilename,
      attemptNumber: attempt.attemptNumber,
    });

    const evaluation = evaluateClinicalExtraction(rawExtraction);

    const updated = await runtime.repository.completeAttemptWithResult(
      document.id,
      attempt.id,
      {
        documentId: document.id,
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

    const durationMs = Date.now() - startedAt;

    logger.info(
      {
        documentId: document.id,
        attemptId: attempt.id,
        attemptNumber: attempt.attemptNumber,
        documentType: updated.documentType,
        status: updated.processingStatus,
        confidenceScore: updated.confidenceScore,
        durationMs,
      },
      'Azure Function completed clinical document processing',
    );

    telemetry.trackEvent('DocumentProcessed', {
      documentId: document.id,
      attemptId: attempt.id,
      attemptNumber: attempt.attemptNumber,
      documentType: updated.documentType ?? 'UNKNOWN',
      status: updated.processingStatus,
    });
    telemetry.trackMetric('DocumentProcessingDurationMs', durationMs, {
      status: updated.processingStatus,
    });

    return {
      status: 200,
      jsonBody: {
        success: true,
        data: {
          documentId: updated.id,
          attemptId: attempt.id,
          attemptNumber: attempt.attemptNumber,
          documentType: updated.documentType,
          status: updated.processingStatus,
          confidenceScore: updated.confidenceScore,
          alreadyProcessed: false,
        },
      },
    };
  } catch (err) {
    const safeErrorMessage =
      err instanceof AppError
        ? err.message
        : err instanceof Error
          ? err.message
          : 'Document processing failed unexpectedly.';

    logger.error(
      {
        documentId: document.id,
        attemptId: attempt.id,
        attemptNumber: attempt.attemptNumber,
        errorMessage: safeErrorMessage,
      },
      'Azure Function document processing failed',
    );

    telemetry.trackException(err instanceof Error ? err : new Error(safeErrorMessage), {
      category: 'processing_failure',
      documentId: document.id,
      attemptId: attempt.id,
      attemptNumber: String(attempt.attemptNumber),
    });

    try {
      await runtime.repository.failAttempt(document.id, attempt.id, safeErrorMessage);
    } catch (persistErr) {
      context.error('Failed to persist FAILED status in PostgreSQL', {
        documentId: document.id,
        attemptId: attempt.id,
        errorName: persistErr instanceof Error ? persistErr.name : 'UnknownError',
      });
      telemetry.trackException(
        persistErr instanceof Error
          ? persistErr
          : new Error('Failed to persist FAILED attempt status'),
        {
          category: 'database_connectivity_failure',
          documentId: document.id,
          attemptId: attempt.id,
        },
      );
    }

    return {
      status: 500,
      jsonBody: {
        success: false,
        error: {
          code: 'PROCESSING_FAILED',
          message: safeErrorMessage,
          documentId: document.id,
          attemptId: attempt.id,
        },
      },
    };
  }
};

app.http('processDocument', {
  methods: ['POST'],
  route: 'process-document',
  authLevel: 'function',
  handler: processDocumentHandler,
});
