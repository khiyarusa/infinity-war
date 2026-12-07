import type { Context } from 'grammy';
import type { Message } from 'grammy/types';
import type { AppDependencies } from '../../app/dependencies.js';
import { uploadConfirmKeyboard, uploadWizardKeyboard } from '../../keyboards/admin.js';
import {
  adminFacingError,
  ensureUserFromContext,
  isGroupChat,
  replyHtml,
  threadIdFromContext,
} from '../helpers.js';
import {
  renderDuplicatePhotoCaption,
  renderUploadCancelled,
  renderUploadConfirm,
  renderUploadSuccess,
  renderUploadWizard,
} from '../../views/admin.js';

const UPLOAD_COMMAND = /^\/upload_card(?:@\w+)?(?:\s|$)/i;

async function authorizeUploadGroup(
  ctx: Context,
  deps: AppDependencies,
): Promise<{ userId: number; groupId: number } | null> {
  if (!ctx.from || !ctx.chat) return null;
  try {
    await deps.permissions.requirePermission(ctx.from.id, 'cards.upload');
  } catch (error) {
    await replyHtml(ctx, adminFacingError(error));
    return null;
  }

  const settings = await deps.configService.getUploadSettings();
  if (!settings.enabled || settings.groupId === null) {
    await replyHtml(
      ctx,
      '⚠️ آپلود کارت هنوز پیکربندی نشده است. گروه آپلود و کانال آرشیو را تنظیم کنید.',
    );
    return null;
  }
  if (settings.groupId !== ctx.chat.id) {
    await replyHtml(ctx, '⛔️ آپلود کارت فقط در گروه آپلود تعیین‌شده انجام می‌شود.');
    return null;
  }
  return { userId: ctx.from.id, groupId: ctx.chat.id };
}

export async function handleUploadCardCommand(ctx: Context, deps: AppDependencies): Promise<void> {
  const allowed = await authorizeUploadGroup(ctx, deps);
  if (!allowed) return;
  const source = ctx.message?.reply_to_message;
  if (!source?.photo || source.photo.length === 0) {
    await replyHtml(
      ctx,
      '📤 <b>روش آپلود</b>\n\nروی یک عکس ریپلای کنید و <code>/upload_card</code> بفرستید، یا عکس را با کپشن <code>/upload_card</code> ارسال کنید.',
    );
    return;
  }
  await startUpload(ctx, deps, source, allowed.userId);
}

export async function handleUploadPhotoMessage(ctx: Context, deps: AppDependencies): Promise<void> {
  const caption = ctx.message?.caption?.trim() ?? '';
  if (!UPLOAD_COMMAND.test(caption)) return;
  const allowed = await authorizeUploadGroup(ctx, deps);
  if (!allowed) return;
  const source = ctx.message;
  if (!source) return;
  await startUpload(ctx, deps, source, allowed.userId);
}

async function startUpload(
  ctx: Context,
  deps: AppDependencies,
  source: Message,
  userId: number,
): Promise<void> {
  if (!ctx.chat || !source.photo || source.photo.length === 0) return;
  const photo = source.photo.at(-1);
  if (!photo) return;

  const active = await deps.uploads.getActiveSession(userId);
  if (active) {
    await replyHtml(
      ctx,
      '⚠️ شما یک فرآیند آپلود ناتمام دارید. ابتدا آن را تکمیل یا لغو کنید.',
      uploadWizardKeyboard(active.id),
    );
    return;
  }

  let sessionId: string | null = null;
  try {
    const session = await deps.uploads.startSession({
      adminId: userId,
      uploadChatId: ctx.chat.id,
      sourceMessageId: source.message_id,
      fileId: photo.file_id,
      fileUniqueId: photo.file_unique_id,
      wizardChatId: ctx.chat.id,
    });
    sessionId = session.id;

    const threadId = threadIdFromContext(ctx);
    const sent = await deps.api.sendPhoto(ctx.chat.id, photo.file_id, {
      caption: renderUploadWizard(session),
      parse_mode: 'HTML',
      reply_markup: uploadWizardKeyboard(session.id),
      ...(threadId !== null ? { message_thread_id: threadId } : {}),
    });
    await deps.uploads.attachWizardMessage(session.id, ctx.chat.id, sent.message_id);
  } catch (error) {
    deps.logger.warn({ err: error, adminId: userId }, 'failed to start upload wizard');
    if (sessionId) {
      await deps.uploads.cancel(sessionId, userId).catch(() => undefined);
    }
    await replyHtml(ctx, `⚠️ ${adminFacingError(error)}`);
  }
}

export async function handleUploadText(ctx: Context, deps: AppDependencies): Promise<boolean> {
  if (!ctx.from || !ctx.chat || !ctx.message?.text) return false;
  if (ctx.message.text.trim().startsWith('/')) return false;
  if (!isGroupChat(ctx)) return false;
  const settings = await deps.configService.getUploadSettings();
  if (!settings.enabled || settings.groupId !== ctx.chat.id) return false;

  const active = await deps.uploads.getActiveSession(ctx.from.id);
  if (!active) return false;
  if (active.step === 'confirm') return false;

  try {
    const result = await deps.uploads.submitStep(active.id, ctx.from.id, ctx.message.text);
    if (result.completedWizard) {
      const nextId = await deps.cards.getNextCardId();
      await deps.api.editMessageCaption(
        active.wizard_chat_id,
        active.wizard_message_id,
        renderUploadConfirm(result.session, nextId, result.duplicates),
        {
          parse_mode: 'HTML',
          reply_markup: uploadConfirmKeyboard(active.id, result.duplicates.length > 0),
        },
      );
      for (const duplicate of result.duplicates.slice(0, 5)) {
        try {
          await deps.api.sendPhoto(ctx.chat.id, duplicate.card.image_file_id, {
            caption: renderDuplicatePhotoCaption(duplicate),
            parse_mode: 'HTML',
          });
        } catch (error) {
          deps.logger.warn(
            { err: error, cardId: duplicate.card.id },
            'failed to send duplicate preview photo',
          );
        }
      }
    } else {
      await deps.api.editMessageCaption(
        active.wizard_chat_id,
        active.wizard_message_id,
        renderUploadWizard(result.session),
        {
          parse_mode: 'HTML',
          reply_markup: uploadWizardKeyboard(active.id),
        },
      );
    }
    return true;
  } catch (error) {
    deps.logger.info({ err: error, adminId: ctx.from.id }, 'upload wizard input rejected');
    const message = adminFacingError(error);
    const latest = await deps.uploads.getActiveSession(ctx.from.id);
    if (latest) {
      await deps.api
        .editMessageCaption(
          latest.wizard_chat_id,
          latest.wizard_message_id,
          `⚠️ ${message}\n\n${renderUploadWizard(latest)}`,
          {
            parse_mode: 'HTML',
            reply_markup: uploadWizardKeyboard(latest.id),
          },
        )
        .catch(() => undefined);
    }
    return true;
  }
}

export async function handleUploadConfirm(
  ctx: Context,
  sessionId: string,
  allowDuplicate: boolean,
  deps: AppDependencies,
): Promise<void> {
  if (!ctx.from) return;
  await ensureUserFromContext(ctx, deps);
  try {
    const { card } = await deps.uploads.confirm(sessionId, ctx.from.id, allowDuplicate);
    const target = ctx.callbackQuery?.message;
    if (target) {
      try {
        await deps.api.editMessageCaption(
          target.chat.id,
          target.message_id,
          renderUploadSuccess(card),
          { parse_mode: 'HTML' },
        );
      } catch (error) {
        deps.logger.warn(
          { err: error, cardId: card.id },
          'card saved but success panel could not be edited',
        );
      }
    }
    await ctx.answerCallbackQuery({ text: `✅ کارت #${card.id} ثبت شد.` });
  } catch (error) {
    deps.logger.warn({ err: error, adminId: ctx.from.id }, 'card confirmation failed');
    await ctx
      .answerCallbackQuery({ text: `⚠️ ${adminFacingError(error)}`, show_alert: true })
      .catch(() => undefined);
  }
}

export async function handleUploadCancel(
  ctx: Context,
  sessionId: string,
  deps: AppDependencies,
): Promise<void> {
  if (!ctx.from) return;
  await ensureUserFromContext(ctx, deps);
  try {
    await deps.uploads.cancel(sessionId, ctx.from.id);
    const target = ctx.callbackQuery?.message;
    if (target) {
      try {
        await deps.api.editMessageCaption(
          target.chat.id,
          target.message_id,
          renderUploadCancelled(),
          {
            parse_mode: 'HTML',
          },
        );
      } catch (error) {
        deps.logger.warn(
          { err: error, sessionId },
          'upload cancelled but cancellation panel could not be edited',
        );
      }
    }
    await ctx.answerCallbackQuery({ text: 'آپلود لغو شد.' });
  } catch (error) {
    await ctx
      .answerCallbackQuery({ text: `⚠️ ${adminFacingError(error)}`, show_alert: true })
      .catch(() => undefined);
  }
}
