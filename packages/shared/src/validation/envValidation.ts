import Joi from 'joi';
import type { AppEnv } from '../types/index';

export const envValidationSchema = Joi.object<AppEnv>({
  NODE_ENV: Joi.string().valid('development', 'test', 'production').default('development'),
  PORT: Joi.number().integer().min(1).max(65535).optional(),
  BACKEND_PORT: Joi.number().integer().min(1).max(65535).default(4000),
  BACKEND_HOST: Joi.string().min(1).default('0.0.0.0'),
  LOG_LEVEL: Joi.string()
    .valid('fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent')
    .default('info'),
  CORS_ORIGIN: Joi.string().allow('').default('http://localhost:5173'),
  WEBSITE_HOSTNAME: Joi.string().allow('').default(''),

  DATABASE_URL: Joi.string()
    .when('NODE_ENV', {
      is: 'production',
      then: Joi.string()
        .pattern(/^postgres(ql)?:\/\//)
        .required()
        .messages({
          'any.required': 'DATABASE_URL is required in production',
          'string.pattern.base': 'DATABASE_URL must be a valid PostgreSQL connection string',
        }),
      otherwise: Joi.string()
        .default('postgresql://clinicworks:clinicworks_dev_password@localhost:5432/clinicworks')
        .when('REPOSITORY_DRIVER', {
          is: 'postgres',
          then: Joi.string()
            .pattern(/^postgres(ql)?:\/\//)
            .messages({
              'string.pattern.base':
                'DATABASE_URL must be a valid PostgreSQL connection string when REPOSITORY_DRIVER=postgres',
            }),
        }),
    }),
  DATABASE_SSL: Joi.boolean().truthy('true').falsy('false').optional(),
  DATABASE_POOL_MAX: Joi.number().integer().min(1).max(100).default(10),

  REPOSITORY_DRIVER: Joi.string()
    .valid('postgres', 'memory')
    .default('postgres')
    .when('NODE_ENV', {
      is: 'production',
      then: Joi.string().valid('postgres').messages({
        'any.only': 'REPOSITORY_DRIVER must be "postgres" in production (in-memory fallback is disabled)',
      }),
    }),
  STORAGE_PROVIDER: Joi.string().valid('local', 'azure_blob').optional(),
  LOCAL_STORAGE_PATH: Joi.string().min(1).default('./uploads'),
  MAX_UPLOAD_SIZE_MB: Joi.number().min(1).max(50).default(10),

  PROCESSING_PROVIDER: Joi.string().valid('mock', 'azure_ai').optional(),
  PROCESSING_MODE: Joi.string().valid('inline', 'logic_app').optional(),
  LOGIC_APP_TRIGGER_URL: Joi.string().uri().allow('').default(''),
  LOGIC_APP_REQUEST_TIMEOUT_MS: Joi.number().integer().min(1000).max(120000).default(15000),

  SERVE_FRONTEND_STATIC: Joi.boolean().truthy('true').falsy('false').optional(),
  FRONTEND_DIST_PATH: Joi.string().allow('').default(''),

  AZURE_REGION: Joi.string().default('centralindia'),
  AZURE_STORAGE_ACCOUNT_NAME: Joi.string().allow('').default(''),
  AZURE_STORAGE_ACCOUNT_URL: Joi.string().uri().allow('').default(''),
  AZURE_STORAGE_CONTAINER_NAME: Joi.string().allow('').default('clinical-documents'),
  AZURE_DOCUMENT_INTELLIGENCE_ENDPOINT: Joi.string().uri().allow('').default(''),
  AZURE_DOCUMENT_INTELLIGENCE_API_VERSION: Joi.string().default('2024-11-30'),
  AZURE_OPENAI_ENDPOINT: Joi.string().uri().allow('').default(''),
  AZURE_OPENAI_DEPLOYMENT_NAME: Joi.string().allow('').default(''),
  AZURE_OPENAI_API_VERSION: Joi.string().default('2024-10-21'),
  AZURE_KEY_VAULT_URL: Joi.string().uri().allow('').default(''),
  APPLICATIONINSIGHTS_CONNECTION_STRING: Joi.string().allow('').default(''),
}).unknown(true);
