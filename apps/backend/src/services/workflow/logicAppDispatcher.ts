import type { IWorkflowDispatcher, WorkflowDispatchPayload } from '@clinicworks/shared';
import { logger } from '@clinicworks/shared/config';
import { ConfigurationError, ProcessingError } from '@clinicworks/shared/utils';
import { recordDependencySpan } from '../../telemetry/azureMonitor';

export interface LogicAppDispatcherConfig {
  triggerUrl: string;
  timeoutMs?: number;
}

const extractSafeHost = (url: string): string => {
  try {
    return new URL(url).host;
  } catch {
    return 'logic-app';
  }
};

export class LogicAppWorkflowDispatcher implements IWorkflowDispatcher {
  private readonly triggerUrl: string;
  private readonly targetHost: string;
  private readonly timeoutMs: number;

  constructor(config: LogicAppDispatcherConfig) {
    const trimmed = config.triggerUrl.trim();
    if (!trimmed) {
      throw new ConfigurationError(
        'LOGIC_APP_TRIGGER_URL is required when PROCESSING_MODE=logic_app.',
      );
    }
    this.triggerUrl = trimmed;
    this.targetHost = extractSafeHost(trimmed);
    this.timeoutMs = config.timeoutMs ?? 15_000;
  }

  public getProviderName = (): string => 'azure-logic-app';

  public dispatch = async (payload: WorkflowDispatchPayload): Promise<void> => {
    const startedAt = Date.now();
    try {
      await recordDependencySpan(
        'POST logic-app/trigger',
        this.targetHost,
        {
          'clinicworks.document.id': payload.documentId,
          'clinicworks.attempt.id': payload.attemptId,
          'clinicworks.attempt.number': payload.attemptNumber,
          'clinicworks.trigger.type': payload.triggerType,
        },
        async () => {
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
        },
      );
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
      throw error;
    }
  };
}
