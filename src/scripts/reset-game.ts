import 'dotenv/config';
import { loadConfig, requireBotToken } from '../config/env.js';
import { createDatabase, connectionFromConfig, pingDatabase } from '../database/client.js';
import { PermissionService } from '../services/permission-service.js';
import { DatabaseResetService } from '../services/database-reset-service.js';
import { createLogger } from '../shared/logger.js';
import { GrammyTelegramApi } from '../telegram/grammy-api.js';

const logger = createLogger(process.env.LOG_LEVEL ?? 'info');

async function main(): Promise<void> {
  if (!process.argv.includes('--yes')) {
    throw new Error('Refusing to reset game data without --yes');
  }
  const config = loadConfig();
  const actorId = config.OWNER_TELEGRAM_ID;
  if (!actorId) {
    throw new Error('OWNER_TELEGRAM_ID is required to attribute the reset');
  }
  const token = requireBotToken(config);
  const db = createDatabase(connectionFromConfig(config));
  const api = new GrammyTelegramApi(token, config.TELEGRAM_API_ROOT || undefined);
  const permissions = new PermissionService(db, config, logger);
  const reset = new DatabaseResetService(db, permissions, config, api, logger);

  try {
    await pingDatabase(db);
    const summary = await reset.getSummary();
    logger.warn({ summary }, 'game reset starting');
    const result = await reset.reset(actorId);
    logger.warn({ result }, 'game reset finished');
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  } finally {
    await db.destroy();
  }
}

main().catch((error: unknown) => {
  logger.error({ err: error }, 'game reset failed');
  process.exitCode = 1;
});
