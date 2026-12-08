import 'dotenv/config';
import { loadConfig, requireBotToken } from './config/env.js';
import { createDependencies } from './app/dependencies.js';
import { startHealthServer } from './app/health.js';
import { createBot, configureBotProfile } from './bot/bot.js';
import {
  closeDatabase,
  createDatabase,
  connectionFromConfig,
  pingDatabase,
} from './database/client.js';
import { migrateToLatest } from './database/migrator.js';
import { createLogger } from './shared/logger.js';
import { GrammyTelegramApi } from './telegram/grammy-api.js';

const bootstrapLogger = createLogger(process.env.LOG_LEVEL ?? 'info');

async function run(): Promise<void> {
  const config = loadConfig();
  const logger = createLogger(config.LOG_LEVEL);
  const token = requireBotToken(config);
  const db = createDatabase(connectionFromConfig(config));
  const api = new GrammyTelegramApi(token, config.TELEGRAM_API_ROOT || undefined);
  const deps = createDependencies(config, logger, db, api);
  const bot = createBot(token, deps);

  let shuttingDown = false;
  const intervals: NodeJS.Timeout[] = [];
  let health: { close(): Promise<void> } = { close: async () => undefined };
  let matchmakingBusy = false;
  let draftBusy = false;
  let battleBusy = false;
  let maintenanceBusy = false;

  async function shutdown(signal: string, exitCode = 0): Promise<void> {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info({ signal }, 'graceful shutdown started');

    const force = setTimeout(() => {
      logger.fatal('graceful shutdown timed out; forcing exit');
      process.exit(exitCode === 0 ? 1 : exitCode);
    }, 15_000);
    force.unref();

    for (const interval of intervals) clearInterval(interval);

    try {
      await bot.stop();
    } catch (error) {
      logger.warn({ err: error }, 'bot stop failed');
    }
    try {
      await health.close();
    } catch (error) {
      logger.warn({ err: error }, 'health server close failed');
    }
    try {
      await closeDatabase(db);
    } catch (error) {
      logger.warn({ err: error }, 'database close failed');
    }

    clearTimeout(force);
    logger.info({ signal }, 'shutdown complete');
    process.exit(exitCode);
  }

  function installSignalHandlers(): void {
    for (const signal of ['SIGINT', 'SIGTERM'] as const) {
      process.on(signal, () => {
        void shutdown(signal);
      });
    }
    process.on('uncaughtException', (error) => {
      logger.fatal({ err: error }, 'uncaught exception');
      void shutdown('uncaughtException', 1);
    });
    process.on('unhandledRejection', (reason) => {
      logger.error({ err: reason }, 'unhandled promise rejection');
    });
  }

  function startIntervals(): void {
    intervals.push(
      setInterval(() => {
        if (matchmakingBusy || shuttingDown) return;
        matchmakingBusy = true;
        void deps.matchmaking
          .processAllQueues()
          .catch((error: unknown) => logger.error({ err: error }, 'matchmaking loop failed'))
          .finally(() => {
            matchmakingBusy = false;
          });
      }, config.MATCHMAKER_INTERVAL_MS),
    );

    intervals.push(
      setInterval(() => {
        if (draftBusy || shuttingDown) return;
        draftBusy = true;
        void deps.draft
          .tick()
          .catch((error: unknown) => logger.error({ err: error }, 'draft scheduler failed'))
          .finally(() => {
            draftBusy = false;
          });
      }, config.DRAFT_TICK_INTERVAL_MS),
    );

    intervals.push(
      setInterval(() => {
        if (battleBusy || shuttingDown) return;
        battleBusy = true;
        void deps.battle
          .tick()
          .catch((error: unknown) => logger.error({ err: error }, 'battle scheduler failed'))
          .finally(() => {
            battleBusy = false;
          });
      }, config.BATTLE_TICK_INTERVAL_MS),
    );

    intervals.push(
      setInterval(() => {
        if (maintenanceBusy || shuttingDown) return;
        maintenanceBusy = true;
        void (async () => {
          try {
            await deps.matches.expireLobbies(50);
            await deps.uploads.cancelStaleSessions(60);
            await deps.updates.cleanup(config.UPDATE_DEDUPE_RETENTION_DAYS);
            deps.rateLimiter.sweep();
          } catch (error) {
            logger.error({ err: error }, 'maintenance loop failed');
          } finally {
            maintenanceBusy = false;
          }
        })();
      }, config.MAINTENANCE_INTERVAL_MS),
    );
  }

  installSignalHandlers();

  await pingDatabase(db);
  if (config.AUTO_MIGRATE) {
    const results = await migrateToLatest(db);
    logger.info({ migrations: results.length }, 'database migrations applied automatically');
  }

  await deps.permissions.syncConfiguredAdmins();
  await deps.configService.logConfigurationStatus();

  health = startHealthServer(config.HEALTH_HOST, config.HEALTH_PORT, db, logger);
  await deps.draft.reconcileOnStartup();
  await deps.battle.reconcileOnStartup();
  startIntervals();

  await configureBotProfile(bot).catch((error: unknown) => {
    logger.warn({ err: error }, 'failed to configure the bot profile');
  });

  logger.info('starting Infinity War bot with long polling');
  await bot.start({
    allowed_updates: ['message', 'callback_query'],
    drop_pending_updates: false,
    onStart: (botInfo) => {
      logger.info({ botId: botInfo.id, username: botInfo.username }, 'Infinity War is online');
    },
  });

  if (!shuttingDown) {
    logger.warn('bot polling stopped unexpectedly');
    await shutdown('polling_stopped', 1);
  }
}

run().catch((error: unknown) => {
  bootstrapLogger.fatal({ err: error }, 'failed to start Infinity War');
  process.exit(1);
});
