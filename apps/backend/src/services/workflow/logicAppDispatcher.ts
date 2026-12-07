import type { IWorkflowDispatcher, WorkflowDispatchPayload } from '@clinicworks/shared';
import { logger } from '@clinicworks/shared/config';
import { telemetry } from '@clinicworks/shared/telemetry';
import { ConfigurationError, ProcessingError } from '@clinicworks/shared/utils';

export interface LogicAppDispatcherConfig {
  triggerUrl: string;
  timeoutMs?: number;
}

export class LogicAppWorkflowDispatcher implements IWorkflowDispatcher {
  private readonly triggerUrl: string;
  private readonly timeoutMs: number;

  constructor(config: LogicAppDispatcherConfig) {
    const trimmed = config.triggerUrl.trim();
    if (!trimmed) {
      throw new ConfigurationError(
        'LOGIC_APP_TRIGGER_URL is required when PROCESSING_MODE=logic_app.',
      );
    }
    this.triggerUrl = trimmed;
    this.timeoutMs = config.timeoutMs ?? 15_000;
  }

  public getProviderName = (): string => 'azure-logic-app';

  public dispatch = async (payload: WorkflowDispatchPayload): Promise<void> => {
    const startedAt = Date.now();
    try {
      const response = await fetch(this.triggerUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          documentId: payload.documentId,
          attemptId: payload.attemptId,
          attemptNumber: payload.attemptNumber,
          triggerType: payload.triggerType,
        }),
        signal: AbortSignal.timeout(this.timeoutMs),
      });

      if (!response.ok) {
        throw new ProcessingError(
          `Azure Logic App workflow trigger rejected request with HTTP ${response.status}.`,
        );
      }

      logger.info(
        {
          documentId: payload.documentId,
          attemptId: payload.attemptId,
          attemptNumber: payload.attemptNumber,
          triggerType: payload.triggerType,
          statusCode: response.status,
          durationMs: Date.now() - startedAt,
        },
        'Dispatched document processing workflow to Azure Logic App',
      );

      telemetry.trackEvent('LogicAppWorkflowDispatched', {
        documentId: payload.documentId,
        attemptId: payload.attemptId,
        attemptNumber: payload.attemptNumber,
        triggerType: payload.triggerType,
      });
    } catch (err) {
      const error =
        err instanceof ProcessingError
          ? err
          : new ProcessingError('Failed to trigger Azure Logic App processing workflow.');
      logger.error(
        {
          err: err instanceof Error ? { name: err.name, message: err.message } : undefined,
          documentId: payload.documentId,
          attemptId: payload.attemptId,
          attemptNumber: payload.attemptNumber,
          triggerType: payload.triggerType,
        },
        'Azure Logic App workflow dispatch failed',
      );
      telemetry.trackException(error, {
        category: 'logic_app_dispatch_failure',
        documentId: payload.documentId,
        attemptId: payload.attemptId,
      });
      throw error;
    }
  };
}
