import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import {
  SpanKind,
  SpanStatusCode,
  trace,
  type Context,
  type Span,
} from '@opentelemetry/api';
import {
  shutdownAzureMonitor,
  useAzureMonitor,
  type AzureMonitorOpenTelemetryOptions,
} from '@azure/monitor-opentelemetry';

// Load local .env before checking APPLICATIONINSIGHTS_CONNECTION_STRING (no-op in Azure App Service)
const candidateEnvPaths = [
  path.resolve(process.cwd(), '.env'),
  path.resolve(process.cwd(), '../../.env'),
];

for (const envPath of candidateEnvPaths) {
  if (fs.existsSync(envPath)) {
    dotenv.config({ path: envPath });
    break;
  }
}

const sensitiveAttributeKeyPattern =
  /(authorization|cookie|x-functions-key|apikey|api_key|password|secret|token|sig|connectionstring|rawtext|ocrtext|prompt|clinical|patient|systolic|diastolic|hba1c|filebuffer)/i;

const urlAttributeKeys = new Set(['url.full', 'http.url', 'http.target']);

const stripQueryString = (value: string): string => {
  const queryIndex = value.indexOf('?');
  return queryIndex >= 0 ? value.slice(0, queryIndex) : value;
};

type SpanProcessorInterface = NonNullable<
  AzureMonitorOpenTelemetryOptions['spanProcessors']
>[number];

class SanitizingSpanProcessor implements SpanProcessorInterface {
  public onStart = (span: Span, _parentContext: Context): void => {
    this.sanitizeSpanAttributes(span as unknown as { attributes?: Record<string, unknown> });
  };

  public onEnd = (span: Parameters<SpanProcessorInterface['onEnd']>[0]): void => {
    this.sanitizeSpanAttributes(span as unknown as { attributes?: Record<string, unknown> });
  };

  public shutdown = async (): Promise<void> => {};

  public forceFlush = async (): Promise<void> => {};

  private sanitizeSpanAttributes = (spanLike: { attributes?: Record<string, unknown> }): void => {
    const attrs = spanLike.attributes;
    if (!attrs) return;

    if ('url.query' in attrs) {
      delete attrs['url.query'];
    }

    for (const key of Object.keys(attrs)) {
      if (sensitiveAttributeKeyPattern.test(key)) {
        attrs[key] = '[REDACTED]';
        continue;
      }

      if (urlAttributeKeys.has(key) && typeof attrs[key] === 'string') {
        attrs[key] = stripQueryString(attrs[key] as string);
      }
    }
  };
}

let azureMonitorEnabled = false;
let initialized = false;

export const initializeAzureMonitor = (): boolean => {
  if (initialized) {
    return azureMonitorEnabled;
  }
  initialized = true;

  const connectionString = process.env.APPLICATIONINSIGHTS_CONNECTION_STRING?.trim();
  if (!connectionString) {
    return false;
  }

  try {
    if (!process.env.OTEL_SERVICE_NAME || process.env.OTEL_SERVICE_NAME.trim().length === 0) {
      process.env.OTEL_SERVICE_NAME =
        process.env.SERVICE_NAME?.trim() || 'clinicworks-webapp';
    }

    useAzureMonitor({
      azureMonitorExporterOptions: {
        connectionString,
      },
      enableLiveMetrics: true,
      enableStandardMetrics: true,
      spanProcessors: [new SanitizingSpanProcessor()],
      instrumentationOptions: {
        http: { enabled: true },
        postgreSql: { enabled: true },
        azureSdk: { enabled: true },
        console: { enabled: true },
      },
    });

    azureMonitorEnabled = true;
    return true;
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown initialization error';
    console.warn(
      `[telemetry] Azure Monitor OpenTelemetry failed to initialize; continuing without telemetry (${message})`,
    );
    azureMonitorEnabled = false;
    return false;
  }
};

export const isAzureMonitorEnabled = (): boolean => azureMonitorEnabled;

export const shutdownBackendTelemetry = async (): Promise<void> => {
  if (!azureMonitorEnabled) {
    return;
  }
  try {
    await shutdownAzureMonitor();
  } catch {
    // Ignore telemetry shutdown errors on process exit
  }
};

export interface DocumentOutcomeTelemetry {
  documentId: string;
  attemptId?: string;
  attemptNumber?: number;
  status: string;
  processingMode: 'inline' | 'logic_app';
  triggerType: 'upload' | 'retry';
  errorCode?: string;
}

export const recordDocumentOutcomeTelemetry = (outcome: DocumentOutcomeTelemetry): void => {
  if (!azureMonitorEnabled) {
    return;
  }

  try {
    const tracer = trace.getTracer('clinicworks-backend');
    const span = tracer.startSpan('clinicworks.document.outcome', {
      kind: SpanKind.INTERNAL,
      attributes: {
        'clinicworks.document.id': outcome.documentId,
        'clinicworks.document.status': outcome.status,
        'clinicworks.processing.mode': outcome.processingMode,
        'clinicworks.trigger.type': outcome.triggerType,
        'clinicworks.outcome.needs_review': outcome.status === 'NEEDS_REVIEW',
        'clinicworks.outcome.failed': outcome.status === 'FAILED',
        ...(outcome.attemptId ? { 'clinicworks.attempt.id': outcome.attemptId } : {}),
        ...(outcome.attemptNumber !== undefined
          ? { 'clinicworks.attempt.number': outcome.attemptNumber }
          : {}),
        ...(outcome.errorCode ? { 'clinicworks.error.code': outcome.errorCode } : {}),
      },
    });

    if (outcome.status === 'FAILED') {
      span.setStatus({ code: SpanStatusCode.ERROR, message: 'Document processing failed' });
    } else {
      span.setStatus({ code: SpanStatusCode.OK });
    }
    span.end();
  } catch {
    // Never disrupt request handling on telemetry errors
  }
};

export const recordDependencySpan = async <T>(
  spanName: string,
  targetHost: string,
  attributes: Record<string, string | number | boolean>,
  operation: () => Promise<T>,
): Promise<T> => {
  if (!azureMonitorEnabled) {
    return operation();
  }

  const tracer = trace.getTracer('clinicworks-backend');
  return tracer.startActiveSpan(
    spanName,
    {
      kind: SpanKind.CLIENT,
      attributes: {
        'server.address': targetHost,
        ...attributes,
      },
    },
    async (span) => {
      try {
        const result = await operation();
        span.setStatus({ code: SpanStatusCode.OK });
        return result;
      } catch (err) {
        const error = err instanceof Error ? err : new Error('Dependency call failed');
        span.recordException(error);
        span.setStatus({ code: SpanStatusCode.ERROR, message: error.message });
        throw err;
      } finally {
        span.end();
      }
    },
  );
};

export const createOtelTelemetrySink = () => ({
  trackEvent: (name: string, properties?: Record<string, string | number | boolean>): void => {
    if (!azureMonitorEnabled) return;
    try {
      const tracer = trace.getTracer('clinicworks-backend');
      const span = tracer.startSpan(`clinicworks.event.${name}`, {
        kind: SpanKind.INTERNAL,
        attributes: properties,
      });
      span.setStatus({ code: SpanStatusCode.OK });
      span.end();
    } catch {
      // Ignore telemetry errors
    }
  },
  trackMetric: (name: string, value: number, properties?: Record<string, string>): void => {
    if (!azureMonitorEnabled) return;
    try {
      const tracer = trace.getTracer('clinicworks-backend');
      const span = tracer.startSpan(`clinicworks.metric.${name}`, {
        kind: SpanKind.INTERNAL,
        attributes: {
          'clinicworks.metric.value': value,
          ...properties,
        },
      });
      span.setStatus({ code: SpanStatusCode.OK });
      span.end();
    } catch {
      // Ignore telemetry errors
    }
  },
  trackException: (error: Error, properties?: Record<string, string>): void => {
    if (!azureMonitorEnabled) return;
    try {
      const tracer = trace.getTracer('clinicworks-backend');
      const span = tracer.startSpan('clinicworks.exception', {
        kind: SpanKind.INTERNAL,
        attributes: properties,
      });
      span.recordException(error);
      span.setStatus({ code: SpanStatusCode.ERROR, message: error.message });
      span.end();
    } catch {
      // Ignore telemetry errors
    }
  },
});

// Initialize immediately on module import (must be imported first in server.ts)
initializeAzureMonitor();
