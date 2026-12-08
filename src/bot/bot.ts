import { Bot } from 'grammy';
import type { AppDependencies } from '../app/dependencies.js';
import { answerCallback, replyHtml } from './helpers.js';
import { handleCallback } from './handlers/callbacks.js';
import { handleDuelCommand } from './handlers/duel.js';
import {
  handleHelp,
  handleHistory,
  handleProfile,
  handleRank,
  handleStart,
} from './handlers/player.js';
import { handleAdminCommand, handleAdminText } from './handlers/admin.js';
import {
  handleUploadCardCommand,
  handleUploadPhotoMessage,
  handleUploadText,
} from './handlers/upload.js';

function buildBot(token: string, apiRoot: string | undefined): Bot {
  return apiRoot ? new Bot(token, { client: { apiRoot } }) : new Bot(token);
}

export function createBot(token: string, deps: AppDependencies): Bot {
  const bot = buildBot(token, deps.config.TELEGRAM_API_ROOT || undefined);

  bot.use(async (ctx, next) => {
    const updateId = ctx.update.update_id;
    const claimed = await deps.updates.claimUpdate(updateId);
    if (!claimed) {
      deps.logger.debug({ updateId }, 'duplicate Telegram update ignored');
      return;
    }
    await next();
  });

  bot.use(async (ctx, next) => {
    const userId = ctx.from?.id;
    if (!userId) return next();
    if (ctx.callbackQuery) {
      const allowed = deps.rateLimiter.consume(
        `callback:${userId}`,
        deps.config.RATE_LIMIT_CALLBACKS_PER_10S,
        10_000,
      );
      if (!allowed) {
        await answerCallback(ctx, '⏳ Please slow down for a moment.', true);
        return;
      }
      return next();
    }
    if (ctx.message?.text?.startsWith('/')) {
      const allowed = deps.rateLimiter.consume(
        `command:${userId}`,
        deps.config.RATE_LIMIT_COMMANDS_PER_10S,
        10_000,
      );
      if (!allowed) {
        await replyHtml(ctx, '⏳ Please slow down for a moment.');
        return;
      }
    }
    return next();
  });

  bot.command('start', (ctx) => handleStart(ctx, deps));
  bot.command(['duel', 'fight'], (ctx) => handleDuelCommand(ctx, deps));
  bot.command('help', (ctx) => handleHelp(ctx));
  bot.command('profile', (ctx) => handleProfile(ctx, deps));
  bot.command('rank', (ctx) => handleRank(ctx, deps));
  bot.command('history', (ctx) => handleHistory(ctx, deps));
  bot.command('admin', (ctx) => handleAdminCommand(ctx, deps));
  bot.command('upload_card', (ctx) => handleUploadCardCommand(ctx, deps));

  bot.on('message:photo', (ctx) => handleUploadPhotoMessage(ctx, deps));

  bot.on('callback_query:data', (ctx) => handleCallback(ctx, deps));

  bot.on('message:text', async (ctx) => {
    if (await handleAdminText(ctx, deps)) return;
    await handleUploadText(ctx, deps);
  });

  bot.catch(async (botError) => {
    const ctx = botError.ctx;
    deps.logger.error(
      { err: botError.error, updateId: ctx.update.update_id },
      'unhandled bot error',
    );
    try {
      if (ctx.callbackQuery) {
        await answerCallback(ctx, 'Something went wrong. Please try again.', true);
      } else if (ctx.chat) {
        await ctx.reply('⚠️ Something went wrong. Please try again in a moment.');
      }
    } catch {
      // Never let error reporting mask the original failure.
    }
  });

  return bot;
}

export async function configureBotCommands(bot: Bot): Promise<void> {
  await bot.api.setMyCommands([
    { command: 'start', description: 'Enter the Super Nova arena' },
    { command: 'duel', description: 'Create a duel challenge in this group' },
    { command: 'fight', description: 'Create a duel challenge in this group' },
    { command: 'profile', description: 'View your duelist profile' },
    { command: 'rank', description: 'View the competitive leaderboard' },
    { command: 'history', description: 'View your recent match history' },
    { command: 'help', description: 'Read the arena guide' },
  ]);
}
