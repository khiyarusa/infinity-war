import 'dotenv/config';
import { loadConfig } from '../config/env.js';
import { createDatabase, connectionFromConfig, pingDatabase } from '../database/client.js';
import { createLogger } from '../shared/logger.js';
import { sql } from 'kysely';

const logger = createLogger(process.env.LOG_LEVEL ?? 'info');

async function main(): Promise<void> {
  const config = loadConfig();
  if (config.isProduction) {
    throw new Error('Refusing to reset a production database');
  }
  if (!/(_test|_dev)$/.test(config.DB_NAME) && !process.argv.includes('--force')) {
    throw new Error(
      `Refusing to reset database "${config.DB_NAME}". Use a *_test / *_dev database or pass --force.`,
    );
  }

  const db = createDatabase(connectionFromConfig(config));
  try {
    await pingDatabase(db);
    const result = await sql<{ table_name: string }>`
      SELECT table_name AS table_name
      FROM information_schema.tables
      WHERE table_schema = DATABASE()
    `.execute(db);

    await sql.raw('SET FOREIGN_KEY_CHECKS = 0').execute(db);
    try {
      for (const row of result.rows) {
        if (!row.table_name) continue;
        const table = row.table_name.replaceAll('`', '``');
        await sql.raw(`DROP TABLE IF EXISTS \`${table}\``).execute(db);
      }
    } finally {
      await sql.raw('SET FOREIGN_KEY_CHECKS = 1').execute(db);
    }
    logger.info({ tables: result.rows.length }, 'database reset complete');
  } finally {
    await db.destroy();
  }
}

main().catch((error: unknown) => {
  logger.error({ err: error }, 'database reset failed');
  process.exitCode = 1;
});
