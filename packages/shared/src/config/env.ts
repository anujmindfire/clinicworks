import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import type { AppEnv } from '../types/index';
import { envValidationSchema } from '../validation/envValidation';

const backendEnvPath = [
  path.resolve(process.cwd(), '.env'),
  path.resolve(process.cwd(), '../../.env'),
];

for (const envPath of backendEnvPath) {
  if (fs.existsSync(envPath)) {
    dotenv.config({ path: envPath });
    break;
  }
}

export const loadEnv = (source: NodeJS.ProcessEnv = process.env): AppEnv => {
  const { error, value } = envValidationSchema.validate(source, {
    abortEarly: false,
    convert: true,
    stripUnknown: false,
  });

  if (error) {
    const formatted = error.details
      .map((detail) => `  - ${detail.path.join('.')}: ${detail.message}`)
      .join('\n');
    throw new Error(`Invalid environment configuration:\n${formatted}`);
  }

  return value;
};

export const resolveAzureStorageAccountUrl = (config: AppEnv = env): string => {
  if (config.AZURE_STORAGE_ACCOUNT_URL.trim().length > 0) {
    return config.AZURE_STORAGE_ACCOUNT_URL.trim().replace(/\/+$/, '');
  }
  if (config.AZURE_STORAGE_ACCOUNT_NAME.trim().length > 0) {
    return `https://${config.AZURE_STORAGE_ACCOUNT_NAME.trim()}.blob.core.windows.net`;
  }
  return '';
};

export const resolveStorageProvider = (config: AppEnv = env): 'local' | 'azure_blob' => {
  if (config.STORAGE_PROVIDER) {
    return config.STORAGE_PROVIDER;
  }
  if (
    config.NODE_ENV === 'production' ||
    config.AZURE_STORAGE_ACCOUNT_NAME.trim().length > 0 ||
    config.AZURE_STORAGE_ACCOUNT_URL.trim().length > 0
  ) {
    return 'azure_blob';
  }
  return 'local';
};

export const resolveProcessingProvider = (config: AppEnv = env): 'mock' | 'azure_ai' => {
  if (config.PROCESSING_PROVIDER) {
    return config.PROCESSING_PROVIDER;
  }
  if (
    config.NODE_ENV === 'production' ||
    (config.AZURE_DOCUMENT_INTELLIGENCE_ENDPOINT.trim().length > 0 &&
      config.AZURE_OPENAI_ENDPOINT.trim().length > 0)
  ) {
    return 'azure_ai';
  }
  return 'mock';
};

export const resolveProcessingMode = (config: AppEnv = env): 'inline' | 'logic_app' => {
  if (config.PROCESSING_MODE) {
    return config.PROCESSING_MODE;
  }
  if (config.LOGIC_APP_TRIGGER_URL.trim().length > 0) {
    return 'logic_app';
  }
  return 'inline';
};

export const resolveDatabaseSsl = (
  config: AppEnv = env,
  databaseUrl: string = config.DATABASE_URL,
): boolean => {
  if (config.NODE_ENV === 'production') {
    return true;
  }
  if (typeof config.DATABASE_SSL === 'boolean') {
    return config.DATABASE_SSL;
  }
  const normalized = databaseUrl.toLowerCase();
  return (
    normalized.includes('.postgres.database.azure.com') ||
    normalized.includes('sslmode=require') ||
    normalized.includes('sslmode=verify-full') ||
    normalized.includes('sslmode=verify-ca')
  );
};

export const resolveListenPort = (config: AppEnv = env): number =>
  config.PORT ?? config.BACKEND_PORT;

export const resolveServeFrontendStatic = (config: AppEnv = env): boolean => {
  if (typeof config.SERVE_FRONTEND_STATIC === 'boolean') {
    return config.SERVE_FRONTEND_STATIC;
  }
  return config.NODE_ENV === 'production';
};

export const env: AppEnv = loadEnv();
export type { AppEnv };
