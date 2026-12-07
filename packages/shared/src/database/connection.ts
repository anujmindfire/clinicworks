import { Sequelize } from 'sequelize';
import { env, resolveDatabaseSsl } from '../config/env';
import { logger } from '../config/logger';
import { initModels, type ClinicWorksModels } from '../models';
import { telemetry } from '../telemetry/index';

export interface DatabaseConnection {
  sequelize: Sequelize;
  models: ClinicWorksModels;
}

export const createSequelizeInstance = (databaseUrl = env.DATABASE_URL): Sequelize => {
  const useSsl = resolveDatabaseSsl(env, databaseUrl);

  return new Sequelize(databaseUrl, {
    dialect: 'postgres',
    logging: (sql) => {
      logger.debug({ sql }, 'Sequelize query');
    },
    pool: {
      max: env.DATABASE_POOL_MAX,
      min: 0,
      acquire: 15_000,
      idle: 30_000,
    },
    dialectOptions: useSsl
      ? {
          ssl: {
            require: true,
            rejectUnauthorized: true,
          },
        }
      : {},
  });
};

export const createDatabaseConnection = (databaseUrl = env.DATABASE_URL): DatabaseConnection => {
  const sequelize = createSequelizeInstance(databaseUrl);
  const models = initModels(sequelize);
  return { sequelize, models };
};

export const checkDatabaseHealth = async (
  sequelize: Sequelize,
): Promise<{ status: 'connected' | 'disconnected'; latencyMs: number | null }> => {
  const start = Date.now();
  try {
    await sequelize.authenticate();
    return {
      status: 'connected',
      latencyMs: Date.now() - start,
    };
  } catch (err) {
    logger.warn({ err }, 'PostgreSQL Sequelize health check failed');
    telemetry.trackException(
      err instanceof Error ? err : new Error('PostgreSQL connectivity check failed'),
      { category: 'database_connectivity_failure' },
    );
    return {
      status: 'disconnected',
      latencyMs: null,
    };
  }
};
