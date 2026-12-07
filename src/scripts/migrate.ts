import 'dotenv/config';
import { loadConfig } from '../config/env.js';
import { createDatabase, connectionFromConfig, pingDatabase } from '../database/client.js';
import { getMigrationStatus, migrateToLatest, rollbackLatest } from '../database/migrator.js';
import { createLogger } from '../shared/logger.js';

const logger = createLogger(process.env.LOG_LEVEL ?? 'info');
const command = process.argv[2] ?? 'up';

async function main(): Promise<void> {
  if (!['up', 'down', 'status'].includes(command)) {
    throw new Error(`Unknown migration command: ${command}`);
  }

  const config = loadConfig();
  const connection = connectionFromConfig(config);
  const db = createDatabase(connection);

  try {
    await pingDatabase(db);

    if (command === 'up') {
      const results = await migrateToLatest(db);
      if (results.length === 0) {
        logger.info('database is already up to date');
      }
      for (const result of results) {
        logger.info({ migration: result.name, status: result.status }, 'migration result');
      }
    } else if (command === 'down') {
      const results = await rollbackLatest(db);
      if (results.length === 0) {
        logger.info('no migration to roll back');
      }
      for (const result of results) {
        logger.info({ migration: result.name, status: result.status }, 'migration rollback result');
      }
    } else {
      const statuses = await getMigrationStatus(db);
      for (const status of statuses) {
        logger.info(
          {
            migration: status.name,
            status: status.status,
            executedAt: status.executedAt?.toISOString(),
          },
          'migration status',
        );
      }
    }
  } finally {
    await db.destroy();
  }
}

main().catch((error: unknown) => {
  logger.error({ err: error }, 'migration command failed');
  process.exitCode = 1;
});
