import fs from 'node:fs/promises';
import path from 'node:path';
import { QueryTypes, type Sequelize } from 'sequelize';
import { createSequelizeInstance } from './connection';
import { logger } from '../config/logger';

const migrationsDir = path.join(__dirname, 'migrations');

export const runMigrations = async (sequelize: Sequelize): Promise<string[]> => {
  await sequelize.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      filename VARCHAR(255) PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  const appliedRows = await sequelize.query<{ filename: string }>(
    'SELECT filename FROM schema_migrations ORDER BY filename ASC',
    { type: QueryTypes.SELECT },
  );
  const appliedSet = new Set(appliedRows.map((row) => row.filename));

  const files = (await fs.readdir(migrationsDir))
    .filter((file) => file.endsWith('.sql'))
    .sort((a, b) => a.localeCompare(b));

  const newlyApplied: string[] = [];

  for (const filename of files) {
    if (appliedSet.has(filename)) {
      continue;
    }

    const sql = await fs.readFile(path.join(migrationsDir, filename), 'utf8');
    const transaction = await sequelize.transaction();
    try {
      await sequelize.query(sql, { transaction });
      await sequelize.query('INSERT INTO schema_migrations (filename) VALUES (:filename)', {
        replacements: { filename },
        transaction,
      });
      await transaction.commit();
      newlyApplied.push(filename);
      logger.info({ migration: filename }, 'Applied database migration');
    } catch (err) {
      await transaction.rollback();
      logger.error({ err, migration: filename }, 'Database migration failed');
      throw err;
    }
  }

  return newlyApplied;
};

if (require.main === module) {
  const sequelize = createSequelizeInstance();
  runMigrations(sequelize)
    .then(async (applied) => {
      if (applied.length === 0) {
        console.log('Database schema is up to date. No new migrations applied.');
      } else {
        console.log(`Applied ${applied.length} migration(s): ${applied.join(', ')}`);
      }
      await sequelize.close();
    })
    .catch(async (err) => {
      console.error('Migration runner failed:', err);
      await sequelize.close();
      process.exit(1);
    });
}
