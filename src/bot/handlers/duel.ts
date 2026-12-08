import type { Context } from 'grammy';
import type { AppDependencies } from '../../app/dependencies.js';
import { privateDuelKeyboard } from '../../keyboards/player.js';
import { renderPrivateDuel, renderGroupOnly } from '../../views/player.js';
import {
  answerCallback,
  chatFromContext,
  ensureMembership,
  ensureUserFromContext,
  isGroupChat,
  playerFacingError,
  replyHtml,
  threadIdFromContext,
} from '../helpers.js';

export async function handleDuelCommand(ctx: Context, deps: AppDependencies): Promise<void> {
  const user = await ensureUserFromContext(ctx, deps);
  if (!isGroupChat(ctx)) {
    if (!(await ensureMembership(ctx, deps, 'reply'))) return;
    await replyHtml(
      ctx,
      renderPrivateDuel(deps.config.BOT_USERNAME ?? null),
      privateDuelKeyboard(deps.config.BOT_USERNAME ?? null),
    );
    return;
  }

  if (!(await ensureMembership(ctx, deps, 'reply'))) return;

  const chat = chatFromContext(ctx);
  if (!chat) {
    await replyHtml(ctx, renderGroupOnly());
    return;
  }

  try {
    await deps.matches.createChallenge({
      chat,
      challenger: user,
      threadId: threadIdFromContext(ctx),
    });
  } catch (error) {
    deps.logger.warn({ err: error, userId: user.telegram_id }, 'duel creation failed');
    await replyHtml(ctx, `⚠️ ${playerFacingError(error)}`);
  }
}

export async function handleAcceptChallenge(
  ctx: Context,
  matchId: number,
  deps: AppDependencies,
): Promise<void> {
  const user = await ensureUserFromContext(ctx, deps);
  if (!(await ensureMembership(ctx, deps, 'callback'))) return;

  try {
    await deps.matches.acceptMatch(matchId, user);
    await answerCallback(ctx, '⚔️ Challenge accepted.');
    try {
      await deps.draft.startMatch(matchId);
    } catch (error) {
      deps.logger.error({ err: error, matchId }, 'draft start failed after acceptance');
    }
  } catch (error) {
    deps.logger.info(
      { err: error, matchId, userId: user.telegram_id },
      'challenge acceptance rejected',
    );
    await answerCallback(ctx, playerFacingError(error), true);
  }
}

export async function handleCancelChallenge(
  ctx: Context,
  matchId: number,
  deps: AppDependencies,
): Promise<void> {
  const user = await ensureUserFromContext(ctx, deps);
  try {
    await deps.matches.cancelMatch(matchId, user.telegram_id);
    await answerCallback(ctx, 'Challenge cancelled.');
  } catch (error) {
    await answerCallback(ctx, playerFacingError(error), true);
  }
}

export async function handleQuickJoin(ctx: Context, deps: AppDependencies): Promise<void> {
  const user = await ensureUserFromContext(ctx, deps);
  if (!(await ensureMembership(ctx, deps, 'callback'))) return;
  if (!isGroupChat(ctx)) {
    await answerCallback(ctx, 'Quick match is available inside groups.', true);
    return;
  }
  const chat = chatFromContext(ctx);
  if (!chat) {
    await answerCallback(ctx, 'This group is not available.', true);
    return;
  }

  try {
    await deps.matchmaking.joinQueue({
      chat,
      user,
      threadId: threadIdFromContext(ctx),
    });
    await answerCallback(ctx, '⚡ Searching for an opponent...');
    void deps.matchmaking.processAllQueues().catch((error: unknown) => {
      deps.logger.error({ err: error }, 'immediate queue processing failed');
    });
  } catch (error) {
    await answerCallback(ctx, playerFacingError(error), true);
  }
}

export async function handleQuickLeave(ctx: Context, deps: AppDependencies): Promise<void> {
  const user = await ensureUserFromContext(ctx, deps);
  try {
    await deps.matchmaking.leaveQueue(user.telegram_id, chatFromContext(ctx)?.id);
    await answerCallback(ctx, 'You left the matchmaking queue.');
  } catch (error) {
    await answerCallback(ctx, playerFacingError(error), true);
  }
}

export async function handleDraftClaim(
  ctx: Context,
  matchId: number,
  position: number,
  deps: AppDependencies,
): Promise<void> {
  const user = await ensureUserFromContext(ctx, deps);
  try {
    const result = await deps.draft.claimCard(matchId, user.telegram_id, position);
    await answerCallback(
      ctx,
      result.kind === 'auction_started'
        ? '🔥 Both claimed — auction started.'
        : result.kind === 'already_claimed'
          ? 'You already claimed this card.'
          : '🔥 Card claimed. Waiting for the claim window.',
    );
  } catch (error) {
    deps.logger.info(
      { err: error, matchId, userId: user.telegram_id, position },
      'draft claim rejected',
    );
    await answerCallback(ctx, playerFacingError(error), true);
  }
}

export async function handleAuctionBid(
  ctx: Context,
  matchId: number,
  auctionId: number,
  increment: number,
  deps: AppDependencies,
): Promise<void> {
  const user = await ensureUserFromContext(ctx, deps);
  try {
    const result = await deps.draft.placeBid(matchId, auctionId, user.telegram_id, increment);
    await answerCallback(
      ctx,
      result.kind === 'settled'
        ? '🏆 Bid accepted — auction settled.'
        : '💰 Bid accepted. You are leading.',
    );
  } catch (error) {
    deps.logger.info(
      { err: error, matchId, auctionId, userId: user.telegram_id, increment },
      'auction bid rejected',
    );
    await answerCallback(ctx, playerFacingError(error), true);
  }
}
