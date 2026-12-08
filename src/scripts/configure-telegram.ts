import 'dotenv/config';
import { Api } from 'grammy';
import {
  ARCHIVE_CHANNEL_DESCRIPTION,
  ARCHIVE_CHANNEL_TITLE,
  BOT_DESCRIPTION,
  BOT_DISPLAY_NAME,
  BOT_SHORT_DESCRIPTION,
  PUBLIC_COMMANDS,
  UPLOAD_GROUP_DESCRIPTION,
  UPLOAD_GROUP_TITLE,
} from '../brand.js';
import { loadConfig, requireBotToken } from '../config/env.js';
import { createDatabase, connectionFromConfig } from '../database/client.js';
import { ConfigService } from '../services/config-service.js';
import { createLogger } from '../shared/logger.js';

const logger = createLogger(process.env.LOG_LEVEL ?? 'info');

async function main(): Promise<void> {
  const config = loadConfig();
  const token = requireBotToken(config);
  const api = new Api(
    token,
    config.TELEGRAM_API_ROOT ? { apiRoot: config.TELEGRAM_API_ROOT } : undefined,
  );
  const db = createDatabase(connectionFromConfig(config));
  const configService = new ConfigService(db, config, logger);

  try {
    await api.setMyName(BOT_DISPLAY_NAME);
    await api.setMyShortDescription(BOT_SHORT_DESCRIPTION);
    await api.setMyDescription(BOT_DESCRIPTION);
    await api.setMyCommands(PUBLIC_COMMANDS.map((command) => ({ ...command })));
    logger.info({ name: BOT_DISPLAY_NAME }, 'bot profile configured');

    const upload = await configService.getUploadSettings();
    if (upload.groupId !== null) {
      await api.setChatTitle(upload.groupId, UPLOAD_GROUP_TITLE).catch((error: unknown) => {
        logger.warn({ err: error, chatId: upload.groupId }, 'upload group title not updated');
      });
      await api
        .setChatDescription(upload.groupId, UPLOAD_GROUP_DESCRIPTION)
        .catch((error: unknown) => {
          logger.warn(
            { err: error, chatId: upload.groupId },
            'upload group description not updated',
          );
        });
    }
    if (upload.archiveChannelId !== null) {
      await api
        .setChatTitle(upload.archiveChannelId, ARCHIVE_CHANNEL_TITLE)
        .catch((error: unknown) => {
          logger.warn(
            { err: error, chatId: upload.archiveChannelId },
            'archive channel title not updated',
          );
        });
      await api
        .setChatDescription(upload.archiveChannelId, ARCHIVE_CHANNEL_DESCRIPTION)
        .catch((error: unknown) => {
          logger.warn(
            { err: error, chatId: upload.archiveChannelId },
            'archive channel description not updated',
          );
        });
    }
    logger.info('Telegram profile and chat copy configured');
  } finally {
    await db.destroy();
  }
}

main().catch((error: unknown) => {
  logger.error({ err: error }, 'Telegram profile configuration failed');
  process.exitCode = 1;
});
