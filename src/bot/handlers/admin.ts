import type { Context } from 'grammy';
import type { AppDependencies } from '../../app/dependencies.js';
import { ADMIN_FLOWS } from '../../services/admin-flow-service.js';
import type { AdminEntry } from '../../services/permission-service.js';
import {
  adminAddAdminKeyboard,
  adminAdminsKeyboard,
  adminBackKeyboard,
  adminCardEditKeyboard,
  adminCardKeyboard,
  adminCardsKeyboard,
  adminHomeKeyboard,
  adminLogsKeyboard,
  adminMatchDetailKeyboard,
  adminMatchesKeyboard,
  adminUploaderAddConfirmKeyboard,
  adminUploaderAddKeyboard,
  adminUploaderCardsKeyboard,
  adminUploaderDetailKeyboard,
  adminUploaderPurgeConfirmKeyboard,
  adminUploaderRemoveConfirmKeyboard,
  adminUploadersKeyboard,
  adminRemoveConfirmKeyboard,
  adminResetConfirmKeyboard,
  adminResetKeyboard,
  adminSearchPromptKeyboard,
  adminSearchResultsKeyboard,
  adminSettingKeyboard,
  adminSettingsKeyboard,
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
  renderAdminMatchDetail,
  renderAdminMatches,
  renderAdmins,
  renderAdminStats,
  renderCardDetail,
  renderCardEditPrompt,
  renderCardEditSuccess,
  renderCardsPage,
  renderNoAdminAccess,
  renderRemoveAdminConfirm,
  renderRemoveAdminSuccess,
  renderResetConfirm,
  renderResetPanel,
  renderResetResult,
  renderSearchPrompt,
  renderSearchResults,
  renderSettingPrompt,
  renderSettings,
  renderUploadHelp,
  renderUploaderAddConfirm,
  renderUploaderAddPrompt,
  renderUploaderCardsPage,
  renderUploaderDetail,
  renderUploaderPurgeConfirm,
  renderUploaderPurgeResult,
  renderUploaderRemoveConfirm,
  renderUploaders,
} from '../../views/admin.js';
import { parseCardStat } from '../../shared/validation.js';
import { describeSettingKey, isEditableSettingKey } from '../../services/config-service.js';

async function renderHome(
  ctx: Context,
  deps: AppDependencies,
): Promise<{ text: string; isOwner: boolean }> {
  const user = await ensureUserFromContext(ctx, deps);
  const [roleTitle, isOwner, stats, settings] = await Promise.all([
    deps.permissions.getRoleTitleFa(user.telegram_id),
    deps.permissions.isOwner(user.telegram_id),
    deps.stats.getStats(),
    deps.configService.getSettingsOverview(),
  ]);
  return {
    text: renderAdminHome(user.first_name, roleTitle, stats, settings),
    isOwner,
  };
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
    adminCardsKeyboard(result.page, totalPages, result.cards),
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
  await editCallbackMessage(ctx, deps, renderCardDetail(card), adminCardKeyboard(page, card));
}

export async function handleAdminCardToggle(
  ctx: Context,
  cardId: number,
  deps: AppDependencies,
): Promise<void> {
  const userId = await requireAdminCallback(ctx, deps);
  if (userId === null) return;
  await deps.permissions.requirePermission(userId, 'cards.manage');
  const card = await deps.cards.requireById(cardId);
  const updated = await deps.cards.setActive(cardId, !card.is_active);
  await deps.permissions.logAction(
    userId,
    updated.is_active ? 'card.activate' : 'card.deactivate',
    'card',
    String(cardId),
    { previous: card.is_active, next: updated.is_active },
  );
  const page = Math.max(0, Math.floor((cardId - 1) / 5));
  await editCallbackMessage(ctx, deps, renderCardDetail(updated), adminCardKeyboard(page, updated));
  await answerCallback(ctx, updated.is_active ? '✅ کارت فعال شد.' : '⛔️ کارت غیرفعال شد.');
}

export async function handleAdminCardEditPrompt(
  ctx: Context,
  cardId: number,
  field: 'name' | 'power' | 'stamina' | 'agility',
  deps: AppDependencies,
): Promise<void> {
  const userId = await requireAdminCallback(ctx, deps);
  if (userId === null) return;
  await deps.permissions.requirePermission(userId, 'cards.manage');
  const card = await deps.cards.requireById(cardId);
  const page = Math.max(0, Math.floor((cardId - 1) / 5));
  await deps.adminFlows.set(
    userId,
    ctx.chat?.id ?? userId,
    ctx.callbackQuery?.message?.message_id ?? null,
    ADMIN_FLOWS.cardEdit,
    JSON.stringify({ cardId, field }),
  );
  await editCallbackMessage(
    ctx,
    deps,
    renderCardEditPrompt(card, field),
    adminCardEditKeyboard(page, cardId),
  );
}

export async function handleAdminUploaders(ctx: Context, deps: AppDependencies): Promise<void> {
  const userId = await requireAdminCallback(ctx, deps);
  if (userId === null) return;
  await deps.permissions.requirePermission(userId, 'uploaders.manage');
  const entries = await deps.uploaders.listUploaders();
  await editCallbackMessage(ctx, deps, renderUploaders(entries), adminUploadersKeyboard(entries));
}

export async function handleAdminUploader(
  ctx: Context,
  targetId: number,
  deps: AppDependencies,
): Promise<void> {
  const userId = await requireAdminCallback(ctx, deps);
  if (userId === null) return;
  await deps.permissions.requirePermission(userId, 'uploaders.manage');
  const detail = await deps.uploaders.getDetail(targetId, true);
  await editCallbackMessage(
    ctx,
    deps,
    renderUploaderDetail(detail),
    adminUploaderDetailKeyboard(detail),
  );
}

export async function handleAdminUploaderAddPrompt(
  ctx: Context,
  deps: AppDependencies,
): Promise<void> {
  const userId = await requireAdminCallback(ctx, deps);
  if (userId === null) return;
  await deps.permissions.requirePermission(userId, 'uploaders.manage');
  await deps.adminFlows.set(
    userId,
    ctx.chat?.id ?? userId,
    ctx.callbackQuery?.message?.message_id ?? null,
    ADMIN_FLOWS.uploaderAdd,
  );
  await editCallbackMessage(ctx, deps, renderUploaderAddPrompt(), adminUploaderAddKeyboard());
}

export async function handleAdminUploaderAddConfirm(
  ctx: Context,
  targetId: number,
  deps: AppDependencies,
): Promise<void> {
  const userId = await requireAdminCallback(ctx, deps);
  if (userId === null) return;
  const detail = await deps.uploaders.addUploader(userId, targetId);
  await editCallbackMessage(
    ctx,
    deps,
    renderUploaderDetail(detail),
    adminUploaderDetailKeyboard(detail),
  );
  await answerCallback(ctx, '✅ نقش آپلودر اضافه شد.');
}

export async function handleAdminUploaderRemovePrompt(
  ctx: Context,
  targetId: number,
  deps: AppDependencies,
): Promise<void> {
  const userId = await requireAdminCallback(ctx, deps);
  if (userId === null) return;
  await deps.permissions.requirePermission(userId, 'uploaders.manage');
  const detail = await deps.uploaders.getDetail(targetId, true);
  await editCallbackMessage(
    ctx,
    deps,
    renderUploaderRemoveConfirm(detail),
    adminUploaderRemoveConfirmKeyboard(targetId),
  );
}

export async function handleAdminUploaderRemoveConfirm(
  ctx: Context,
  targetId: number,
  deps: AppDependencies,
): Promise<void> {
  const userId = await requireAdminCallback(ctx, deps);
  if (userId === null) return;
  await deps.uploaders.removeUploader(userId, targetId);
  const entries = await deps.uploaders.listUploaders();
  await editCallbackMessage(ctx, deps, renderUploaders(entries), adminUploadersKeyboard(entries));
  await answerCallback(ctx, '✅ نقش آپلودر حذف شد.');
}

export async function handleAdminUploaderPurgePrompt(
  ctx: Context,
  targetId: number,
  deps: AppDependencies,
): Promise<void> {
  const userId = await requireAdminCallback(ctx, deps);
  if (userId === null) return;
  await deps.permissions.requirePermission(userId, 'uploaders.manage');
  const detail = await deps.uploaders.getDetail(targetId, true);
  await editCallbackMessage(
    ctx,
    deps,
    renderUploaderPurgeConfirm(detail),
    adminUploaderPurgeConfirmKeyboard(targetId),
  );
}

export async function handleAdminUploaderPurgeConfirm(
  ctx: Context,
  targetId: number,
  deps: AppDependencies,
): Promise<void> {
  const userId = await requireAdminCallback(ctx, deps);
  if (userId === null) return;
  const result = await deps.uploaders.deleteUploadedCards(userId, targetId);
  const detail = await deps.uploaders.getDetail(targetId, true).catch(() => null);
  const entries = await deps.uploaders.listUploaders();
  const keyboard = detail ? adminUploaderDetailKeyboard(detail) : adminUploadersKeyboard(entries);
  await editCallbackMessage(ctx, deps, renderUploaderPurgeResult(result, detail), keyboard);
  await answerCallback(ctx, '✅ پاک‌سازی انجام شد.');
}

export async function handleAdminUploaderCards(
  ctx: Context,
  targetId: number,
  page: number,
  deps: AppDependencies,
): Promise<void> {
  const userId = await requireAdminCallback(ctx, deps);
  if (userId === null) return;
  await deps.permissions.requirePermission(userId, 'uploaders.manage');
  const detail = await deps.uploaders.getDetail(targetId, true);
  const data = await deps.uploaders.listCards(targetId, page, 5);
  const totalPages = Math.max(1, Math.ceil(data.total / data.pageSize));
  await editCallbackMessage(
    ctx,
    deps,
    renderUploaderCardsPage(data, detail),
    adminUploaderCardsKeyboard(targetId, data.page, totalPages, data.cards),
  );
}

export async function handleAdminMatches(
  ctx: Context,
  page: number,
  deps: AppDependencies,
): Promise<void> {
  const userId = await requireAdminCallback(ctx, deps);
  if (userId === null) return;
  await deps.permissions.requirePermission(userId, 'matches.view');
  const data = await deps.history.listAdminHistory(page, 10);
  await editCallbackMessage(ctx, deps, renderAdminMatches(data), adminMatchesKeyboard(data));
}

export async function handleAdminMatch(
  ctx: Context,
  resultId: number,
  deps: AppDependencies,
): Promise<void> {
  const userId = await requireAdminCallback(ctx, deps);
  if (userId === null) return;
  await deps.permissions.requirePermission(userId, 'matches.view');
  const report = await deps.history.getAdminHistoryDetail(resultId);
  await editCallbackMessage(ctx, deps, renderAdminMatchDetail(report), adminMatchDetailKeyboard(0));
}

export async function handleAdminSettings(ctx: Context, deps: AppDependencies): Promise<void> {
  const userId = await requireAdminCallback(ctx, deps);
  if (userId === null) return;
  await deps.permissions.requireOwner(userId);
  const settings = await deps.configService.getSettingsOverview();
  await editCallbackMessage(ctx, deps, renderSettings(settings), adminSettingsKeyboard());
}

export async function handleAdminSettingPrompt(
  ctx: Context,
  key: string,
  deps: AppDependencies,
): Promise<void> {
  const userId = await requireAdminCallback(ctx, deps);
  if (userId === null) return;
  await deps.permissions.requireOwner(userId);
  if (!isEditableSettingKey(key)) {
    await answerCallback(ctx, 'این تنظیم قابل ویرایش نیست.', true);
    return;
  }
  const settings = await deps.configService.getSettingsOverview();
  await deps.adminFlows.set(
    userId,
    ctx.chat?.id ?? userId,
    ctx.callbackQuery?.message?.message_id ?? null,
    ADMIN_FLOWS.settingsSet,
    key,
  );
  await editCallbackMessage(ctx, deps, renderSettingPrompt(key, settings), adminSettingKeyboard());
}

export async function handleAdminResetPanel(ctx: Context, deps: AppDependencies): Promise<void> {
  const userId = await requireAdminCallback(ctx, deps);
  if (userId === null) return;
  await deps.permissions.requireOwner(userId);
  const summary = await deps.reset.getSummary();
  await editCallbackMessage(ctx, deps, renderResetPanel(summary), adminResetKeyboard(summary));
}

export async function handleAdminResetConfirmPrompt(
  ctx: Context,
  deps: AppDependencies,
): Promise<void> {
  const userId = await requireAdminCallback(ctx, deps);
  if (userId === null) return;
  await deps.permissions.requireOwner(userId);
  const summary = await deps.reset.getSummary();
  if (summary.activeMatches > 0) {
    await answerCallback(ctx, 'ابتدا مسابقات فعال را تمام یا لغو کنید.', true);
    return;
  }
  await deps.adminFlows.set(
    userId,
    ctx.chat?.id ?? userId,
    ctx.callbackQuery?.message?.message_id ?? null,
    ADMIN_FLOWS.databaseReset,
  );
  await editCallbackMessage(ctx, deps, renderResetConfirm(summary), adminResetConfirmKeyboard());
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
          reply_markup: adminSearchResultsKeyboard(cards),
        });
      } else {
        await deps.api.sendMessage(flow.chat_id, resultText, {
          ...replyOptions,
          reply_markup: adminSearchResultsKeyboard(cards),
        });
      }
      return true;
    }

    if (flow.flow === ADMIN_FLOWS.uploaderAdd) {
      await deps.permissions.requirePermission(ctx.from.id, 'uploaders.manage');
      try {
        const target = await deps.uploaders.resolveIdentifier(text);
        const detail = await deps.uploaders.getDetail(target.telegram_id, true);
        await deps.adminFlows.clear(ctx.from.id);
        const confirmText = renderUploaderAddConfirm(detail);
        if (flow.message_id) {
          await deps.api.editMessageText(flow.chat_id, flow.message_id, confirmText, {
            ...replyOptions,
            reply_markup: adminUploaderAddConfirmKeyboard(target.telegram_id),
          });
        } else {
          await deps.api.sendMessage(flow.chat_id, confirmText, {
            ...replyOptions,
            reply_markup: adminUploaderAddConfirmKeyboard(target.telegram_id),
          });
        }
      } catch (error) {
        const message = adminFacingError(error);
        const errorText = `⚠️ ${message}\n\n${renderUploaderAddPrompt()}`;
        if (flow.message_id) {
          await deps.api
            .editMessageText(flow.chat_id, flow.message_id, errorText, {
              ...replyOptions,
              reply_markup: adminUploaderAddKeyboard(),
            })
            .catch(() => undefined);
        } else {
          await deps.api
            .sendMessage(flow.chat_id, errorText, {
              ...replyOptions,
              reply_markup: adminUploaderAddKeyboard(),
            })
            .catch(() => undefined);
        }
      }
      return true;
    }

    if (flow.flow === ADMIN_FLOWS.settingsSet) {
      await deps.permissions.requireOwner(ctx.from.id);
      const key = flow.payload ?? '';
      if (!isEditableSettingKey(key)) {
        await deps.adminFlows.clear(ctx.from.id);
        return true;
      }
      try {
        await deps.configService.updateSetting(key, text, ctx.from.id);
      } catch (error) {
        const settings = await deps.configService.getSettingsOverview();
        const errorText = `⚠️ ${adminFacingError(error)}\n\n${renderSettingPrompt(key, settings)}`;
        if (flow.message_id) {
          await deps.api
            .editMessageText(flow.chat_id, flow.message_id, errorText, {
              ...replyOptions,
              reply_markup: adminSettingKeyboard(),
            })
            .catch(() => undefined);
        }
        return true;
      }
      await deps.adminFlows.clear(ctx.from.id);
      const settings = await deps.configService.getSettingsOverview();
      const success = renderSettings(settings, `${describeSettingKey(key)} بروزرسانی شد.`);
      if (flow.message_id) {
        await deps.api.editMessageText(flow.chat_id, flow.message_id, success, {
          ...replyOptions,
          reply_markup: adminSettingsKeyboard(),
        });
      } else {
        await deps.api.sendMessage(flow.chat_id, success, {
          ...replyOptions,
          reply_markup: adminSettingsKeyboard(),
        });
      }
      return true;
    }

    if (flow.flow === ADMIN_FLOWS.databaseReset) {
      await deps.permissions.requireOwner(ctx.from.id);
      if (text !== 'RESET') {
        await deps.adminFlows.clear(ctx.from.id);
        const home = await renderHome(ctx, deps);
        if (flow.message_id) {
          await deps.api.editMessageText(flow.chat_id, flow.message_id, home.text, {
            ...replyOptions,
            reply_markup: adminHomeKeyboard(home.isOwner),
          });
        }
        return true;
      }
      try {
        const result = await deps.reset.reset(ctx.from.id);
        await deps.adminFlows.clear(ctx.from.id);
        if (flow.message_id) {
          await deps.api.editMessageText(flow.chat_id, flow.message_id, renderResetResult(result), {
            ...replyOptions,
            reply_markup: adminBackKeyboard(),
          });
        } else {
          await deps.api.sendMessage(flow.chat_id, renderResetResult(result), {
            ...replyOptions,
            reply_markup: adminBackKeyboard(),
          });
        }
      } catch (error) {
        await deps.adminFlows.clear(ctx.from.id);
        const summary = await deps.reset.getSummary();
        const text = `⚠️ ${adminFacingError(error)}\n\n${renderResetPanel(summary)}`;
        if (flow.message_id) {
          await deps.api
            .editMessageText(flow.chat_id, flow.message_id, text, {
              ...replyOptions,
              reply_markup: adminResetKeyboard(summary),
            })
            .catch(() => undefined);
        }
      }
      return true;
    }

    if (flow.flow === ADMIN_FLOWS.cardEdit) {
      await deps.permissions.requirePermission(ctx.from.id, 'cards.manage');
      let payload: { cardId?: unknown; field?: unknown };
      try {
        payload = JSON.parse(flow.payload ?? '{}') as { cardId?: unknown; field?: unknown };
      } catch {
        await deps.adminFlows.clear(ctx.from.id);
        return true;
      }
      const cardId = typeof payload.cardId === 'number' ? payload.cardId : null;
      const field =
        payload.field === 'name' ||
        payload.field === 'power' ||
        payload.field === 'stamina' ||
        payload.field === 'agility'
          ? payload.field
          : null;
      if (cardId === null || field === null) {
        await deps.adminFlows.clear(ctx.from.id);
        return true;
      }
      const card = await deps.cards.requireById(cardId);
      const updated =
        field === 'name'
          ? await deps.cards.updateCard(cardId, { name: text })
          : await deps.cards.updateCard(cardId, {
              [field]: parseCardStat(
                text,
                field === 'power' ? 'قدرت' : field === 'stamina' ? 'استقامت' : 'چابکی',
              ),
            });
      await deps.permissions.logAction(ctx.from.id, 'card.update', 'card', String(cardId), {
        field,
        before: field === 'name' ? card.name : card[field],
        after: field === 'name' ? updated.name : updated[field],
      });
      await deps.adminFlows.clear(ctx.from.id);
      const page = Math.max(0, Math.floor((cardId - 1) / 5));
      const success = renderCardEditSuccess(updated);
      if (flow.message_id) {
        await deps.api.editMessageText(flow.chat_id, flow.message_id, success, {
          ...replyOptions,
          reply_markup: adminCardKeyboard(page, updated),
        });
      } else {
        await deps.api.sendMessage(flow.chat_id, success, {
          ...replyOptions,
          reply_markup: adminCardKeyboard(page, updated),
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
    if (flow.flow === ADMIN_FLOWS.uploaderAdd) {
      await deps.permissions.requirePermission(ctx.from.id, 'uploaders.manage');
      try {
        const target = await deps.uploaders.resolveIdentifier(text);
        const detail = await deps.uploaders.getDetail(target.telegram_id, true);
        await deps.adminFlows.clear(ctx.from.id);
        const confirmText = renderUploaderAddConfirm(detail);
        if (flow.message_id) {
          await deps.api.editMessageText(flow.chat_id, flow.message_id, confirmText, {
            ...replyOptions,
            reply_markup: adminUploaderAddConfirmKeyboard(target.telegram_id),
          });
        } else {
          await deps.api.sendMessage(flow.chat_id, confirmText, {
            ...replyOptions,
            reply_markup: adminUploaderAddConfirmKeyboard(target.telegram_id),
          });
        }
      } catch (error) {
        const message = adminFacingError(error);
        const errorText = `⚠️ ${message}\n\n${renderUploaderAddPrompt()}`;
        if (flow.message_id) {
          await deps.api
            .editMessageText(flow.chat_id, flow.message_id, errorText, {
              ...replyOptions,
              reply_markup: adminUploaderAddKeyboard(),
            })
            .catch(() => undefined);
        } else {
          await deps.api
            .sendMessage(flow.chat_id, errorText, {
              ...replyOptions,
              reply_markup: adminUploaderAddKeyboard(),
            })
            .catch(() => undefined);
        }
      }
      return true;
    }

    if (flow.flow === ADMIN_FLOWS.settingsSet) {
      await deps.permissions.requireOwner(ctx.from.id);
      const key = flow.payload ?? '';
      if (!isEditableSettingKey(key)) {
        await deps.adminFlows.clear(ctx.from.id);
        return true;
      }
      try {
        await deps.configService.updateSetting(key, text, ctx.from.id);
      } catch (error) {
        const settings = await deps.configService.getSettingsOverview();
        const errorText = `⚠️ ${adminFacingError(error)}\n\n${renderSettingPrompt(key, settings)}`;
        if (flow.message_id) {
          await deps.api
            .editMessageText(flow.chat_id, flow.message_id, errorText, {
              ...replyOptions,
              reply_markup: adminSettingKeyboard(),
            })
            .catch(() => undefined);
        }
        return true;
      }
      await deps.adminFlows.clear(ctx.from.id);
      const settings = await deps.configService.getSettingsOverview();
      const success = renderSettings(settings, `${describeSettingKey(key)} بروزرسانی شد.`);
      if (flow.message_id) {
        await deps.api.editMessageText(flow.chat_id, flow.message_id, success, {
          ...replyOptions,
          reply_markup: adminSettingsKeyboard(),
        });
      } else {
        await deps.api.sendMessage(flow.chat_id, success, {
          ...replyOptions,
          reply_markup: adminSettingsKeyboard(),
        });
      }
      return true;
    }

    if (flow.flow === ADMIN_FLOWS.databaseReset) {
      await deps.permissions.requireOwner(ctx.from.id);
      if (text !== 'RESET') {
        await deps.adminFlows.clear(ctx.from.id);
        const home = await renderHome(ctx, deps);
        if (flow.message_id) {
          await deps.api.editMessageText(flow.chat_id, flow.message_id, home.text, {
            ...replyOptions,
            reply_markup: adminHomeKeyboard(home.isOwner),
          });
        }
        return true;
      }
      try {
        const result = await deps.reset.reset(ctx.from.id);
        await deps.adminFlows.clear(ctx.from.id);
        if (flow.message_id) {
          await deps.api.editMessageText(flow.chat_id, flow.message_id, renderResetResult(result), {
            ...replyOptions,
            reply_markup: adminBackKeyboard(),
          });
        } else {
          await deps.api.sendMessage(flow.chat_id, renderResetResult(result), {
            ...replyOptions,
            reply_markup: adminBackKeyboard(),
          });
        }
      } catch (error) {
        await deps.adminFlows.clear(ctx.from.id);
        const summary = await deps.reset.getSummary();
        const text = `⚠️ ${adminFacingError(error)}\n\n${renderResetPanel(summary)}`;
        if (flow.message_id) {
          await deps.api
            .editMessageText(flow.chat_id, flow.message_id, text, {
              ...replyOptions,
              reply_markup: adminResetKeyboard(summary),
            })
            .catch(() => undefined);
        }
      }
      return true;
    }

    if (flow.flow === ADMIN_FLOWS.cardEdit) {
      try {
        const payload = JSON.parse(flow.payload ?? '{}') as { cardId?: unknown; field?: unknown };
        const cardId = typeof payload.cardId === 'number' ? payload.cardId : null;
        const field =
          payload.field === 'name' ||
          payload.field === 'power' ||
          payload.field === 'stamina' ||
          payload.field === 'agility'
            ? payload.field
            : null;
        if (cardId !== null && field !== null) {
          const card = await deps.cards.getById(cardId);
          if (card) {
            const page = Math.max(0, Math.floor((cardId - 1) / 5));
            const text = `⚠️ ${message}\n\n${renderCardEditPrompt(card, field)}`;
            if (flow.message_id) {
              await deps.api
                .editMessageText(flow.chat_id, flow.message_id, text, {
                  parse_mode: 'HTML',
                  reply_markup: adminCardEditKeyboard(page, cardId),
                })
                .catch(() => undefined);
            } else {
              await deps.api
                .sendMessage(flow.chat_id, text, {
                  parse_mode: 'HTML',
                  reply_markup: adminCardEditKeyboard(page, cardId),
                })
                .catch(() => undefined);
            }
            return true;
          }
        }
      } catch {
        // Fall through to the generic error panel.
      }
    }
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
