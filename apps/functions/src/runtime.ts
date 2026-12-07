import {
  env,
  resolveAzureStorageAccountUrl,
} from '@clinicworks/shared/config';
import { createDatabaseConnection, type DatabaseConnection } from '@clinicworks/shared/database';
import { AzureDocumentProcessorAdapter } from '@clinicworks/shared/processing';
import { PostgresDocumentRepository } from '@clinicworks/shared/repositories';
import { AzureBlobStorageAdapter } from '@clinicworks/shared/storage';
import { initializeTelemetry } from '@clinicworks/shared/telemetry';

export interface FunctionRuntime {
  db: DatabaseConnection;
  repository: PostgresDocumentRepository;
  storage: AzureBlobStorageAdapter;
  processor: AzureDocumentProcessorAdapter;
}

let cachedRuntime: FunctionRuntime | null = null;

export const getFunctionRuntime = (): FunctionRuntime => {
  if (cachedRuntime) {
    return cachedRuntime;
  }

  initializeTelemetry('clinicworks-functions');

  const db = createDatabaseConnection(env.DATABASE_URL);
  const repository = new PostgresDocumentRepository(db.sequelize, db.models);
  const storage = new AzureBlobStorageAdapter({
    accountName: env.AZURE_STORAGE_ACCOUNT_NAME,
    accountUrl: resolveAzureStorageAccountUrl(env),
    containerName: env.AZURE_STORAGE_CONTAINER_NAME,
  });
  const processor = new AzureDocumentProcessorAdapter({
    documentIntelligenceEndpoint: env.AZURE_DOCUMENT_INTELLIGENCE_ENDPOINT,
    documentIntelligenceApiVersion: env.AZURE_DOCUMENT_INTELLIGENCE_API_VERSION,
    openAiEndpoint: env.AZURE_OPENAI_ENDPOINT,
    openAiDeploymentName: env.AZURE_OPENAI_DEPLOYMENT_NAME,
    openAiApiVersion: env.AZURE_OPENAI_API_VERSION,
  });

  cachedRuntime = { db, repository, storage, processor };
  return cachedRuntime;
};
