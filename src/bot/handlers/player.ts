import type { Context } from 'grammy';
import type { AppDependencies } from '../../app/dependencies.js';
import {
  helpKeyboard,
  mainMenuKeyboard,
  membershipKeyboard,
  membershipVerifiedKeyboard,
  profileKeyboard,
} from '../../keyboards/player.js';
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
    await answerCallback(ctx, 'Open a private chat with Super Nova first.', true);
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
