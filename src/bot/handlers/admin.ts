import type { Context } from 'grammy';
import type { AppDependencies } from '../../app/dependencies.js';
import { ADMIN_FLOWS } from '../../services/admin-flow-service.js';
import type { AdminEntry } from '../../services/permission-service.js';
import {
  adminAddAdminKeyboard,
  adminAdminsKeyboard,
  adminBackKeyboard,
  adminCardKeyboard,
  adminCardsKeyboard,
  adminHomeKeyboard,
  adminLogsKeyboard,
  adminRemoveConfirmKeyboard,
  adminSearchPromptKeyboard,
  adminSearchResultsKeyboard,
  adminStatsKeyboard,
} from '../../keyboards/admin.js';
import {
  adminFacingError,
  answerCallback,
  editCallbackMessage,
  ensureUserFromContext,
  isPrivateChat,
  replyHtml,
} from '../helpers.js';
import {
  renderAddAdminPrompt,
  renderAddAdminSuccess,
  renderAdminHome,
  renderAdminLogs,
  renderAdmins,
  renderAdminStats,
  renderCardDetail,
  renderCardsPage,
  renderNoAdminAccess,
  renderRemoveAdminConfirm,
  renderRemoveAdminSuccess,
  renderSearchPrompt,
  renderSearchResults,
  renderUploadHelp,
} from '../../views/admin.js';

async function renderHome(
  ctx: Context,
  deps: AppDependencies,
): Promise<{ text: string; isOwner: boolean }> {
  const user = await ensureUserFromContext(ctx, deps);
  const roleTitle = await deps.permissions.getRoleTitleFa(user.telegram_id);
  const isOwner = await deps.permissions.isOwner(user.telegram_id);
  return { text: renderAdminHome(user.first_name, roleTitle), isOwner };
}

export async function handleAdminCommand(ctx: Context, deps: AppDependencies): Promise<void> {
  const user = await ensureUserFromContext(ctx, deps);
  if (!(await deps.permissions.isAdmin(user.telegram_id))) {
    await replyHtml(ctx, renderNoAdminAccess());
    return;
  }
  if (!isPrivateChat(ctx)) {
    await replyHtml(ctx, '⛔️ پنل مدیریت فقط در چت خصوصی در دسترس است.');
    return;
  }

  await deps.adminFlows.clear(user.telegram_id);
  const home = await renderHome(ctx, deps);
  await replyHtml(ctx, home.text, adminHomeKeyboard(home.isOwner));
}

export async function handleAdminHome(ctx: Context, deps: AppDependencies): Promise<void> {
  const user = await ensureUserFromContext(ctx, deps);
  await deps.permissions.requirePermission(user.telegram_id, 'admin.panel');
  if (!isPrivateChat(ctx)) {
    await answerCallback(ctx, 'پنل مدیریت فقط در چت خصوصی در دسترس است.', true);
    return;
  }
  await deps.adminFlows.clear(user.telegram_id);
  const home = await renderHome(ctx, deps);
  await editCallbackMessage(ctx, deps, home.text, adminHomeKeyboard(home.isOwner));
}

async function requireAdminCallback(ctx: Context, deps: AppDependencies): Promise<number | null> {
  if (!ctx.from) return null;
  await ensureUserFromContext(ctx, deps);
  if (!isPrivateChat(ctx)) {
    await answerCallback(ctx, 'پنل مدیریت فقط در چت خصوصی در دسترس است.', true);
    return null;
  }
  return ctx.from.id;
}

export async function handleAdminCards(
  ctx: Context,
  page: number,
  deps: AppDependencies,
): Promise<void> {
  const userId = await requireAdminCallback(ctx, deps);
  if (userId === null) return;
  await deps.permissions.requirePermission(userId, 'cards.view');
  let result = await deps.cards.list(page, 5);
  if (result.cards.length === 0 && page > 0) {
    result = await deps.cards.list(Math.max(0, page - 1), 5);
  }
  const totalPages = Math.max(1, Math.ceil(result.total / result.pageSize));
  await editCallbackMessage(
    ctx,
    deps,
    renderCardsPage(result),
    adminCardsKeyboard(result.page, totalPages),
  );
}

export async function handleAdminCard(
  ctx: Context,
  cardId: number,
  deps: AppDependencies,
): Promise<void> {
  const userId = await requireAdminCallback(ctx, deps);
  if (userId === null) return;
  await deps.permissions.requirePermission(userId, 'cards.view');
  const card = await deps.cards.getById(cardId);
  if (!card) {
    await answerCallback(ctx, 'کارت پیدا نشد.', true);
    return;
  }
  const page = Math.max(0, Math.floor((cardId - 1) / 5));
  await editCallbackMessage(ctx, deps, renderCardDetail(card), adminCardKeyboard(page));
}

export async function handleAdminUploadHelp(ctx: Context, deps: AppDependencies): Promise<void> {
  const userId = await requireAdminCallback(ctx, deps);
  if (userId === null) return;
  await deps.permissions.requirePermission(userId, 'cards.upload');
  const settings = await deps.configService.getUploadSettings();
  await editCallbackMessage(ctx, deps, renderUploadHelp(settings), adminBackKeyboard());
}

export async function handleAdminStats(ctx: Context, deps: AppDependencies): Promise<void> {
  const userId = await requireAdminCallback(ctx, deps);
  if (userId === null) return;
  await deps.permissions.requirePermission(userId, 'stats.view');
  const stats = await deps.stats.getStats();
  await editCallbackMessage(ctx, deps, renderAdminStats(stats), adminStatsKeyboard());
}

export async function handleAdminLogs(ctx: Context, deps: AppDependencies): Promise<void> {
  const userId = await requireAdminCallback(ctx, deps);
  if (userId === null) return;
  await deps.permissions.requirePermission(userId, 'logs.view');
  const actions = await deps.permissions.getRecentActions(12);
  await editCallbackMessage(ctx, deps, renderAdminLogs(actions), adminLogsKeyboard());
}

export async function handleAdminAdmins(ctx: Context, deps: AppDependencies): Promise<void> {
  const userId = await requireAdminCallback(ctx, deps);
  if (userId === null) return;
  await deps.permissions.requirePermission(userId, 'admins.manage');
  const entries = await deps.permissions.listAdmins();
  await editCallbackMessage(ctx, deps, renderAdmins(entries), adminAdminsKeyboard(entries));
}

export async function handleAdminAddPrompt(ctx: Context, deps: AppDependencies): Promise<void> {
  const userId = await requireAdminCallback(ctx, deps);
  if (userId === null) return;
  await deps.permissions.requireOwner(userId);
  const target = ctx.callbackQuery?.message;
  await deps.adminFlows.set(
    userId,
    ctx.chat?.id ?? userId,
    target?.message_id ?? null,
    ADMIN_FLOWS.addAdmin,
  );
  await editCallbackMessage(ctx, deps, renderAddAdminPrompt(), adminAddAdminKeyboard());
}

async function findAdminEntry(deps: AppDependencies, userId: number): Promise<AdminEntry> {
  const entries = await deps.permissions.listAdmins();
  const entry = entries.find((candidate) => candidate.userId === userId);
  if (!entry) throw new Error('Admin entry not found');
  return entry;
}

export async function handleAdminRemovePrompt(
  ctx: Context,
  targetId: number,
  deps: AppDependencies,
): Promise<void> {
  const userId = await requireAdminCallback(ctx, deps);
  if (userId === null) return;
  await deps.permissions.requireOwner(userId);
  const entry = await findAdminEntry(deps, targetId).catch(() => null);
  if (!entry) {
    await answerCallback(ctx, 'مدیر مورد نظر پیدا نشد.', true);
    return;
  }
  if (entry.roles.includes('owner')) {
    await answerCallback(ctx, 'نقش مالک قابل حذف نیست.', true);
    return;
  }
  await editCallbackMessage(
    ctx,
    deps,
    renderRemoveAdminConfirm(entry),
    adminRemoveConfirmKeyboard(targetId),
  );
}

export async function handleAdminRemoveConfirm(
  ctx: Context,
  targetId: number,
  deps: AppDependencies,
): Promise<void> {
  const userId = await requireAdminCallback(ctx, deps);
  if (userId === null) return;
  await deps.permissions.requireOwner(userId);
  const entry = await findAdminEntry(deps, targetId).catch(() => null);
  if (!entry) {
    await answerCallback(ctx, 'مدیر مورد نظر پیدا نشد.', true);
    return;
  }
  await deps.permissions.removeAdmin(userId, targetId);
  const entries = await deps.permissions.listAdmins();
  await editCallbackMessage(
    ctx,
    deps,
    renderRemoveAdminSuccess(entry),
    adminAdminsKeyboard(entries),
  );
  await answerCallback(ctx, '✅ مدیر حذف شد.');
}

export async function handleAdminSearchPrompt(ctx: Context, deps: AppDependencies): Promise<void> {
  const userId = await requireAdminCallback(ctx, deps);
  if (userId === null) return;
  await deps.permissions.requirePermission(userId, 'cards.view');
  await deps.adminFlows.set(
    userId,
    ctx.chat?.id ?? userId,
    ctx.callbackQuery?.message?.message_id ?? null,
    ADMIN_FLOWS.cardSearch,
  );
  await editCallbackMessage(ctx, deps, renderSearchPrompt(), adminSearchPromptKeyboard());
}

export async function handleAdminText(ctx: Context, deps: AppDependencies): Promise<boolean> {
  if (!ctx.from || !ctx.message?.text || !isPrivateChat(ctx)) return false;
  const text = ctx.message.text.trim();
  if (!text || text.startsWith('/')) return false;

  const flow = await deps.adminFlows.get(ctx.from.id);
  if (!flow) return false;

  const replyOptions = {
    parse_mode: 'HTML' as const,
    link_preview_options: { is_disabled: true },
  };

  try {
    if (flow.flow === ADMIN_FLOWS.cardSearch) {
      await deps.permissions.requirePermission(ctx.from.id, 'cards.view');
      const cards = await deps.cards.search(text, 10);
      await deps.adminFlows.clear(ctx.from.id);
      const resultText = renderSearchResults(text, cards);
      if (flow.message_id) {
        await deps.api.editMessageText(flow.chat_id, flow.message_id, resultText, {
          ...replyOptions,
          reply_markup: adminSearchResultsKeyboard(),
        });
      } else {
        await deps.api.sendMessage(flow.chat_id, resultText, {
          ...replyOptions,
          reply_markup: adminSearchResultsKeyboard(),
        });
      }
      return true;
    }

    if (flow.flow === ADMIN_FLOWS.addAdmin) {
      await deps.permissions.requireOwner(ctx.from.id);
      if (!/^\d+$/.test(text) || !Number.isSafeInteger(Number(text))) {
        if (flow.message_id) {
          await deps.api.editMessageText(
            flow.chat_id,
            flow.message_id,
            `⚠️ شناسه نامعتبر است.\n\n${renderAddAdminPrompt()}`,
            { ...replyOptions, reply_markup: adminAddAdminKeyboard() },
          );
        }
        return true;
      }
      const targetId = Number(text);
      await deps.permissions.addAdmin(ctx.from.id, targetId);
      await deps.adminFlows.clear(ctx.from.id);
      const entry = await findAdminEntry(deps, targetId);
      const success = renderAddAdminSuccess(entry);
      if (flow.message_id) {
        await deps.api.editMessageText(flow.chat_id, flow.message_id, success, {
          ...replyOptions,
          reply_markup: adminBackKeyboard(),
        });
      } else {
        await deps.api.sendMessage(flow.chat_id, success, {
          ...replyOptions,
          reply_markup: adminBackKeyboard(),
        });
      }
      return true;
    }

    return false;
  } catch (error) {
    deps.logger.warn({ err: error, adminId: ctx.from.id }, 'admin flow failed');
    const message = adminFacingError(error);
    if (flow.message_id) {
      await deps.api
        .editMessageText(flow.chat_id, flow.message_id, `⚠️ ${message}`, {
          parse_mode: 'HTML',
          reply_markup: adminBackKeyboard(),
        })
        .catch(() => undefined);
    } else {
      await deps.api
        .sendMessage(flow.chat_id, `⚠️ ${message}`, {
          parse_mode: 'HTML',
          reply_markup: adminBackKeyboard(),
        })
        .catch(() => undefined);
    }
    return true;
  }
}
