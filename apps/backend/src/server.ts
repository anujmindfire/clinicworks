import {
  createOtelTelemetrySink,
  isAzureMonitorEnabled,
  shutdownBackendTelemetry,
} from './telemetry/azureMonitor';
import type { Sequelize } from 'sequelize';
import type {
  DocumentProcessingContext,
  IDocumentProcessor,
  IDocumentRepository,
  IStorageService,
  IWorkflowDispatcher,
  RawDocumentExtraction,
} from '@clinicworks/shared';
import {
  env,
  logger,
  resolveAzureStorageAccountUrl,
  resolveListenPort,
  resolveProcessingMode,
  resolveProcessingProvider,
  resolveServeFrontendStatic,
  resolveStorageProvider,
} from '@clinicworks/shared/config';
import { createDatabaseConnection } from '@clinicworks/shared/database';
import {
  InMemoryDocumentRepository,
  PostgresDocumentRepository,
} from '@clinicworks/shared/repositories';
import { registerTelemetrySink } from '@clinicworks/shared/telemetry';
import { ConfigurationError } from '@clinicworks/shared/utils';
import { LocalStorageService } from './services/storage/localStorageService';
import { AzureBlobStorageAdapter } from './services/storage/azureBlobStorageAdapter';
import { MockDocumentProcessor } from './services/processing/mockDocumentProcessor';
import { AzureDocumentProcessorAdapter } from './services/processing/azureDocumentProcessorAdapter';
import { LogicAppWorkflowDispatcher } from './services/workflow/logicAppDispatcher';
import { createApp } from './app';

if (isAzureMonitorEnabled()) {
  registerTelemetrySink(createOtelTelemetrySink());
}

class RemoteAzureWorkflowProcessorDescriptor implements IDocumentProcessor {
  public getProviderName = (): string => 'azure-logic-app+function-pipeline';

  public isMock = (): boolean => false;

  public extract = async (
    _fileBuffer: Buffer,
    _context: DocumentProcessingContext,
  ): Promise<RawDocumentExtraction> => {
    throw new ConfigurationError(
      'Inline processing is disabled when PROCESSING_MODE=logic_app. Processing runs in Azure Function.',
    );
  };
}

const createStorageAdapter = (): IStorageService => {
  const storageProvider = resolveStorageProvider(env);
  if (storageProvider === 'azure_blob') {
    return new AzureBlobStorageAdapter({
      accountName: env.AZURE_STORAGE_ACCOUNT_NAME,
      accountUrl: resolveAzureStorageAccountUrl(env),
      containerName: env.AZURE_STORAGE_CONTAINER_NAME,
    });
  }
  return new LocalStorageService(env.LOCAL_STORAGE_PATH);
};

const createProcessorAdapter = (processingMode: 'inline' | 'logic_app'): IDocumentProcessor => {
  if (processingMode === 'logic_app') {
    return new RemoteAzureWorkflowProcessorDescriptor();
  }

  const provider = resolveProcessingProvider(env);
  if (provider === 'azure_ai') {
    return new AzureDocumentProcessorAdapter({
      documentIntelligenceEndpoint: env.AZURE_DOCUMENT_INTELLIGENCE_ENDPOINT,
      documentIntelligenceApiVersion: env.AZURE_DOCUMENT_INTELLIGENCE_API_VERSION,
      openAiEndpoint: env.AZURE_OPENAI_ENDPOINT,
      openAiDeploymentName: env.AZURE_OPENAI_DEPLOYMENT_NAME,
      openAiApiVersion: env.AZURE_OPENAI_API_VERSION,
    });
  }

  return new MockDocumentProcessor();
};

const buildAllowedCorsOrigins = (): string => {
  const origins = env.CORS_ORIGIN.split(',')
    .map((item) => item.trim())
    .filter(Boolean);

  if (env.WEBSITE_HOSTNAME.trim().length > 0) {
    origins.push(`https://${env.WEBSITE_HOSTNAME.trim()}`);
  }

  return Array.from(new Set(origins)).join(',');
};

const startServer = (): void => {
  let sequelize: Sequelize | null = null;
  let repository: IDocumentRepository;

  if (env.REPOSITORY_DRIVER === 'memory') {
    if (env.NODE_ENV === 'production') {
      throw new ConfigurationError(
        'In-memory repository is strictly prohibited in production. Configure PostgreSQL via DATABASE_URL.',
      );
    }
    logger.warn(
      'Running with REPOSITORY_DRIVER=memory (non-persistent). Use REPOSITORY_DRIVER=postgres for Sequelize PostgreSQL persistence.',
    );
    repository = new InMemoryDocumentRepository();
  } else {
    const db = createDatabaseConnection(env.DATABASE_URL);
    sequelize = db.sequelize;
    repository = new PostgresDocumentRepository(db.sequelize, db.models);
  }

  const processingMode = resolveProcessingMode(env);
  const storage = createStorageAdapter();
  const processor = createProcessorAdapter(processingMode);

  let workflowDispatcher: IWorkflowDispatcher | undefined;
  if (processingMode === 'logic_app') {
    workflowDispatcher = new LogicAppWorkflowDispatcher({
      triggerUrl: env.LOGIC_APP_TRIGGER_URL,
      timeoutMs: env.LOGIC_APP_REQUEST_TIMEOUT_MS,
    });
  }

  const serveFrontendStatic = resolveServeFrontendStatic(env);
  const listenPort = resolveListenPort(env);

  const app = createApp({
    repository,
    storage,
    processor,
    workflowDispatcher,
    processingMode,
    corsOrigin: buildAllowedCorsOrigins(),
    maxUploadSizeMb: env.MAX_UPLOAD_SIZE_MB,
    serveFrontendStatic,
    frontendDistPath: env.FRONTEND_DIST_PATH || undefined,
  });

  const server = app.listen(listenPort, env.BACKEND_HOST, () => {
    logger.info(
      {
        host: env.BACKEND_HOST,
        port: listenPort,
        nodeEnv: env.NODE_ENV,
        repositoryDriver: env.REPOSITORY_DRIVER,
        storageProvider: storage.getProviderName(),
        processorProvider: processor.getProviderName(),
        processingMode,
        serveFrontendStatic,
        isMockProcessor: processor.isMock(),
        azureMonitorEnabled: isAzureMonitorEnabled(),
        otelServiceName: process.env.OTEL_SERVICE_NAME ?? 'clinicworks-webapp',
      },
      `ClinicWorks Backend listening on http://${env.BACKEND_HOST}:${listenPort}`,
    );
  });

  const shutdown = async (signal: string) => {
    logger.info({ signal }, 'Shutting down ClinicWorks Backend gracefully');
    server.close(async () => {
      if (sequelize) {
        await sequelize.close();
      }
      await shutdownBackendTelemetry();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
};

startServer();
