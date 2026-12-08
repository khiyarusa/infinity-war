import type { Context } from 'grammy';
import type { InlineKeyboardMarkup as GrammyKeyboardMarkup, User } from 'grammy/types';
import type { UserRow } from '../database/types.js';
import type { AppDependencies } from '../app/dependencies.js';
import { membershipKeyboard } from '../keyboards/player.js';
import { isAppError } from '../shared/errors.js';
import type { InlineKeyboardMarkup } from '../telegram/types.js';
import { renderMembershipRequired } from '../views/player.js';

export interface ChatContext {
  id: number;
  title: string;
  type: string;
}

export function toUserInput(user: User) {
  return {
    id: user.id,
    username: user.username ?? null,
    first_name: user.first_name || 'Duelist',
    last_name: user.last_name ?? null,
    language_code: user.language_code ?? null,
  };
}

export async function ensureUserFromContext(ctx: Context, deps: AppDependencies): Promise<UserRow> {
  if (!ctx.from) {
    throw new Error('Telegram context has no user');
  }
  return deps.users.ensureUser(toUserInput(ctx.from));
}

export function chatFromContext(ctx: Context): ChatContext | null {
  if (!ctx.chat) return null;
  return {
    id: ctx.chat.id,
    title: (ctx.chat as { title?: string }).title ?? 'Infinity War Group',
    type: ctx.chat.type,
  };
}

export function isGroupChat(ctx: Context): boolean {
  return ctx.chat?.type === 'group' || ctx.chat?.type === 'supergroup';
}

export function isPrivateChat(ctx: Context): boolean {
  return ctx.chat?.type === 'private';
}

export function threadIdFromContext(ctx: Context): number | null {
  const fromMessage = ctx.message?.message_thread_id;
  if (typeof fromMessage === 'number') return fromMessage;
  const fromCallback = ctx.callbackQuery?.message?.message_thread_id;
  if (typeof fromCallback === 'number') return fromCallback;
  return null;
}

export function callbackTarget(
  ctx: Context,
): { chatId: number; messageId: number; hasPhoto: boolean } | null {
  const message = ctx.callbackQuery?.message;
  if (!message) return null;
  return {
    chatId: message.chat.id,
    messageId: message.message_id,
    hasPhoto: Boolean(message.photo && message.photo.length > 0),
  };
}

export async function editCallbackMessage(
  ctx: Context,
  deps: AppDependencies,
  text: string,
  keyboard?: InlineKeyboardMarkup,
): Promise<boolean> {
  const target = callbackTarget(ctx);
  if (!target) return false;
  const replyMarkup = keyboard ? { reply_markup: keyboard } : {};
  if (target.hasPhoto) {
    return deps.api.editMessageCaption(target.chatId, target.messageId, text, {
      parse_mode: 'HTML',
      ...replyMarkup,
    });
  }
  return deps.api.editMessageText(target.chatId, target.messageId, text, {
    parse_mode: 'HTML',
    link_preview_options: { is_disabled: true },
    ...replyMarkup,
  });
}

export async function replyHtml(
  ctx: Context,
  text: string,
  keyboard?: InlineKeyboardMarkup,
): Promise<void> {
  await ctx.reply(text, {
    parse_mode: 'HTML',
    link_preview_options: { is_disabled: true },
    ...(keyboard ? { reply_markup: keyboard as unknown as GrammyKeyboardMarkup } : {}),
  });
}

export async function answerCallback(
  ctx: Context,
  text?: string,
  showAlert = false,
): Promise<void> {
  try {
    await ctx.answerCallbackQuery({
      ...(text ? { text } : {}),
      ...(showAlert ? { show_alert: true } : {}),
    });
  } catch {
    // Expired callback queries are harmless.
  }
}

const PLAYER_ERRORS: Record<string, string> = {
  PLAYER_BUSY: 'You are already in another duel or waiting in the matchmaking queue.',
  SELF_CHALLENGE: 'You cannot accept your own challenge.',
  MATCH_UNAVAILABLE: 'This duel is no longer available.',
  MATCH_EXPIRED: 'This challenge has expired.',
  MATCH_TAKEN: 'Another duelist accepted this challenge first.',
  NOT_CHALLENGER: 'Only the challenger can cancel this lobby.',
  NOT_QUEUED: 'You are not in the matchmaking queue.',
  QUEUE_WRONG_CHAT: 'This queue belongs to another group.',
  NOT_ENOUGH_CARDS: 'At least 10 active cards are required to start a duel.',
  MATCH_NOT_READY: 'This match is not ready for the card draft.',
  DRAFT_NOT_ACTIVE: 'The card draft is not active.',
  NOT_PARTICIPANT: 'You are not a participant in this match.',
  CLAIM_CLOSED: 'The claim window has closed. The card is being resolved.',
  ALREADY_CLAIMED: 'You already claimed this card.',
  CARD_LIMIT: 'This duelist already owns five cards.',
  AUCTION_NOT_OPEN: 'This auction is no longer open.',
  AUCTION_ENDED: 'The auction deadline has passed. It is being settled.',
  ALREADY_LEADING: 'You are already the highest bidder. Wait for a counterbid.',
  INSUFFICIENT_SHARDS: 'That bid exceeds the remaining shard balance.',
  INVALID_BID: 'That bid increment is not valid.',
  CARD_ALREADY_AWARDED: 'This card has already been awarded.',
  BATTLE_COMPLETED: 'This battle has already been completed.',
  INVALID_BATTLE: 'This battle snapshot is not valid yet.',
  FORBIDDEN: 'You are not allowed to do that.',
  NOT_FOUND: 'That arena could not be found.',
  DELIVERY_FAILED: 'The arena message could not be posted. Please try again.',
  VALIDATION: 'That input is not valid.',
  CONFLICT: 'That action is no longer available.',
};

export function playerFacingError(error: unknown): string {
  if (isAppError(error)) {
    return PLAYER_ERRORS[error.code] ?? 'That action could not be completed.';
  }
  return 'Something went wrong. Please try again in a moment.';
}

export function adminFacingError(error: unknown): string {
  if (isAppError(error) && error.userMessage) return error.userMessage;
  return 'عملیات انجام نشد. لطفاً دوباره تلاش کنید.';
}

export async function ensureMembership(
  ctx: Context,
  deps: AppDependencies,
  mode: 'reply' | 'edit' | 'callback',
): Promise<boolean> {
  if (!ctx.from) return false;
  const status = await deps.membership.check(ctx.from.id);
  if (!status.enabled || status.member) return true;

  const text = renderMembershipRequired(status.settings);
  const keyboard = status.settings.inviteUrl
    ? membershipKeyboard(status.settings.inviteUrl)
    : undefined;
  if (mode === 'callback') {
    await answerCallback(ctx, 'Join our channel first, then tap Verify.', true);
    return false;
  }
  if (mode === 'edit') {
    await editCallbackMessage(ctx, deps, text, keyboard);
    return false;
  }
  await replyHtml(ctx, text, keyboard);
  return false;
}
