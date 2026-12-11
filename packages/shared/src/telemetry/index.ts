import * as appInsights from 'applicationinsights';
import type { ITelemetryService } from '../types/index';
import { env } from '../config/env';
import { logger } from '../config/logger';

let initialized = false;

const sensitiveKeyPattern =
  /(token|secret|password|authorization|cookie|key|sig|connectionstring|rawtext|ocrtext|prompt|content|buffer|documenttext)/i;

const sanitizeProperties = (
  properties?: Record<string, string | number | boolean>,
): Record<string, string> => {
  if (!properties) return {};
  const sanitized: Record<string, string> = {};
  for (const [key, value] of Object.entries(properties)) {
    if (sensitiveKeyPattern.test(key)) {
      sanitized[key] = '[REDACTED]';
    } else {
      sanitized[key] = String(value).slice(0, 500);
    }
  }
  return sanitized;
};

export const initializeTelemetry = (
  serviceName = 'clinicworks-backend',
  connectionString = env.APPLICATIONINSIGHTS_CONNECTION_STRING,
): boolean => {
  if (initialized) {
    return Boolean(appInsights.defaultClient);
  }

  initialized = true;

  if (!connectionString || connectionString.trim().length === 0) {
    logger.debug(
      { serviceName },
      'APPLICATIONINSIGHTS_CONNECTION_STRING not set; Application Insights telemetry disabled',
    );
    return false;
  }

  try {
    appInsights
      .setup(connectionString.trim())
      .setAutoCollectRequests(true)
      .setAutoCollectPerformance(true, false)
      .setAutoCollectExceptions(true)
      .setAutoCollectDependencies(true)
      .setAutoCollectConsole(false)
      .setSendLiveMetrics(false)
      .start();

    if (appInsights.defaultClient) {
      appInsights.defaultClient.context.tags[appInsights.defaultClient.context.keys.cloudRole] =
        serviceName;
    }

    logger.info({ serviceName }, 'Application Insights telemetry initialized');
    return true;
  } catch (err) {
    logger.warn({ err, serviceName }, 'Failed to initialize Application Insights telemetry');
    return false;
  }
};

let customTelemetrySink: ITelemetryService | null = null;

export const registerTelemetrySink = (sink: ITelemetryService | null): void => {
  customTelemetrySink = sink;
};

export const telemetry: ITelemetryService = {
  trackEvent: (name, properties) => {
    try {
      const sanitized = sanitizeProperties(properties);
      if (customTelemetrySink) {
        customTelemetrySink.trackEvent(name, sanitized);
        return;
      }
      appInsights.defaultClient?.trackEvent({
        name,
        properties: sanitized,
      });
    } catch {
      // Never allow telemetry errors to disrupt application flow
    }
  },
  trackMetric: (name, value, properties) => {
    try {
      const sanitized = sanitizeProperties(properties);
      if (customTelemetrySink) {
        customTelemetrySink.trackMetric(name, value, sanitized);
        return;
      }
      appInsights.defaultClient?.trackMetric({
        name,
        value,
        properties: sanitized,
      });
    } catch {
      // Never allow telemetry errors to disrupt application flow
    }
  },
  trackException: (error, properties) => {
    try {
      const sanitized = sanitizeProperties(properties);
      if (customTelemetrySink) {
        customTelemetrySink.trackException(error, sanitized);
        return;
      }
      appInsights.defaultClient?.trackException({
        exception: error,
        properties: sanitized,
      });
    } catch {
      // Never allow telemetry errors to disrupt application flow
    }
  },
};

export const flushTelemetry = async (): Promise<void> => {
  try {
    if (appInsights.defaultClient) {
      await appInsights.defaultClient.flush();
    }
  } catch {
    // Ignore flush failures during shutdown
  }
};
