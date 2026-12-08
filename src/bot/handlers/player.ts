import type { Context } from 'grammy';
import type { AppDependencies } from '../../app/dependencies.js';
import {
  helpKeyboard,
  mainMenuKeyboard,
  membershipKeyboard,
  membershipVerifiedKeyboard,
  profileKeyboard,
} from '../../keyboards/player.js';
import { historyDetailKeyboard, historyKeyboard, rankKeyboard } from '../../keyboards/social.js';
import { renderHistoryDetail, renderHistoryList } from '../../views/history.js';
import { renderLeaderboard } from '../../views/ranking.js';
import {
  answerCallback,
  editCallbackMessage,
  ensureMembership,
  ensureUserFromContext,
  isPrivateChat,
  replyHtml,
} from '../helpers.js';
import {
  renderGroupStart,
  renderHelp,
  renderMembershipRequired,
  renderMembershipVerified,
  renderProfile,
  renderWelcome,
} from '../../views/player.js';

export async function handleStart(ctx: Context, deps: AppDependencies): Promise<void> {
  const user = await ensureUserFromContext(ctx, deps);
  if (!(await ensureMembership(ctx, deps, 'reply'))) return;

  if (isPrivateChat(ctx)) {
    const profile = await deps.users.getProfile(user.telegram_id);
    const support = await deps.configService.getSupportUsername();
    await replyHtml(ctx, renderWelcome(user.first_name, profile), mainMenuKeyboard(support));
    return;
  }

  await replyHtml(ctx, renderGroupStart(user.first_name), helpKeyboard());
}

export async function handleHelp(ctx: Context): Promise<void> {
  await replyHtml(ctx, renderHelp(), helpKeyboard());
}

export async function handleProfile(ctx: Context, deps: AppDependencies): Promise<void> {
  const user = await ensureUserFromContext(ctx, deps);
  if (!(await ensureMembership(ctx, deps, 'reply'))) return;
  const profile = await deps.users.getProfile(user.telegram_id);
  if (!profile) {
    await replyHtml(ctx, '⚠️ Your profile could not be loaded. Try /start again.');
    return;
  }
  await replyHtml(ctx, renderProfile(profile), profileKeyboard());
}

export async function handleMenuHome(ctx: Context, deps: AppDependencies): Promise<void> {
  if (!isPrivateChat(ctx)) {
    await answerCallback(ctx, 'Open a private chat with Infinity War first.', true);
    return;
  }
  if (!(await ensureMembership(ctx, deps, 'edit'))) return;
  const user = await ensureUserFromContext(ctx, deps);
  const profile = await deps.users.getProfile(user.telegram_id);
  const support = await deps.configService.getSupportUsername();
  await editCallbackMessage(
    ctx,
    deps,
    renderWelcome(user.first_name, profile),
    mainMenuKeyboard(support),
  );
}

export async function handleMenuProfile(ctx: Context, deps: AppDependencies): Promise<void> {
  if (!isPrivateChat(ctx)) {
    await answerCallback(ctx, 'Use /profile to view your record.', true);
    return;
  }
  if (!(await ensureMembership(ctx, deps, 'edit'))) return;
  const user = await ensureUserFromContext(ctx, deps);
  const profile = await deps.users.getProfile(user.telegram_id);
  if (!profile) {
    await answerCallback(ctx, 'Profile not found. Try /start.', true);
    return;
  }
  await editCallbackMessage(ctx, deps, renderProfile(profile), profileKeyboard());
}

export async function handleMenuHelp(ctx: Context, deps: AppDependencies): Promise<void> {
  await editCallbackMessage(ctx, deps, renderHelp(), helpKeyboard());
}

export async function handleRank(ctx: Context, deps: AppDependencies, page = 0): Promise<void> {
  const user = await ensureUserFromContext(ctx, deps);
  const data = await deps.ranking.getLeaderboard(page, 10);
  await replyHtml(ctx, renderLeaderboard(data, user.telegram_id), rankKeyboard(data));
}

export async function handleRankPage(
  ctx: Context,
  page: number,
  deps: AppDependencies,
): Promise<void> {
  const user = await ensureUserFromContext(ctx, deps);
  const data = await deps.ranking.getLeaderboard(page, 10);
  await editCallbackMessage(
    ctx,
    deps,
    renderLeaderboard(data, user.telegram_id),
    rankKeyboard(data),
  );
}

export async function handleMenuRank(ctx: Context, deps: AppDependencies): Promise<void> {
  await handleRankPage(ctx, 0, deps);
}

export async function handleHistory(ctx: Context, deps: AppDependencies, page = 0): Promise<void> {
  const user = await ensureUserFromContext(ctx, deps);
  const data = await deps.history.listPlayerHistory(user.telegram_id, page, 8);
  await replyHtml(
    ctx,
    renderHistoryList(data, user.telegram_id),
    historyKeyboard(data, data.entries, user.telegram_id),
  );
}

export async function handleHistoryPage(
  ctx: Context,
  page: number,
  deps: AppDependencies,
): Promise<void> {
  const user = await ensureUserFromContext(ctx, deps);
  const data = await deps.history.listPlayerHistory(user.telegram_id, page, 8);
  await editCallbackMessage(
    ctx,
    deps,
    renderHistoryList(data, user.telegram_id),
    historyKeyboard(data, data.entries, user.telegram_id),
  );
}

export async function handleMenuHistory(ctx: Context, deps: AppDependencies): Promise<void> {
  await handleHistoryPage(ctx, 0, deps);
}

export async function handleHistoryView(
  ctx: Context,
  resultId: number,
  deps: AppDependencies,
): Promise<void> {
  const user = await ensureUserFromContext(ctx, deps);
  const report = await deps.history.getPlayerHistoryDetail(resultId, user.telegram_id);
  await editCallbackMessage(
    ctx,
    deps,
    renderHistoryDetail(report, user.telegram_id),
    historyDetailKeyboard(0),
  );
}

export async function handleMembershipVerify(ctx: Context, deps: AppDependencies): Promise<void> {
  const user = await ensureUserFromContext(ctx, deps);
  const status = await deps.membership.check(user.telegram_id, true);

  if (!status.enabled || status.member) {
    await editCallbackMessage(
      ctx,
      deps,
      renderMembershipVerified(user.first_name),
      membershipVerifiedKeyboard(),
    );
    await answerCallback(ctx, '✅ Membership verified.');
    return;
  }

  const inviteUrl = status.settings.inviteUrl;
  await editCallbackMessage(
    ctx,
    deps,
    renderMembershipRequired(status.settings),
    inviteUrl ? membershipKeyboard(inviteUrl) : undefined,
  );
  await answerCallback(ctx, '❌ Membership not found. Join the channel, then verify again.', true);
}
