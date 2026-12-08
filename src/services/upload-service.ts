import { randomUUID } from 'node:crypto';
import { BRAND_HASHTAG, BRAND_ICON, BRAND_NAME_UPPER } from '../brand.js';
import type { Database } from '../database/client.js';
import type { CardRow, UploadSessionRow, UserRow } from '../database/types.js';
import {
  ConflictError,
  ConfigurationError,
  ForbiddenError,
  NotFoundError,
} from '../shared/errors.js';
import type { Logger } from '../shared/logger.js';
import { normalizeCardName, parseCardStat, validateCardName } from '../shared/validation.js';
import type { TelegramApi } from '../telegram/types.js';
import type { CardService, DuplicateMatch } from './card-service.js';
import type { ConfigService } from './config-service.js';
import type { PermissionService } from './permission-service.js';

export interface StartUploadInput {
  adminId: number;
  uploadChatId: number;
  sourceMessageId: number;
  fileId: string;
  fileUniqueId: string;
  wizardChatId: number;
}

export interface UploadStepResult {
  session: UploadSessionRow;
  duplicates: DuplicateMatch[];
  completedWizard: boolean;
}

function parseDuplicateIds(raw: string | null): number[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (value): value is number => typeof value === 'number' && Number.isSafeInteger(value),
    );
  } catch {
    return [];
  }
}

export class UploadService {
  constructor(
    private readonly db: Database,
    private readonly cards: CardService,
    private readonly permissions: PermissionService,
    private readonly configService: ConfigService,
    private readonly api: TelegramApi,
    private readonly logger: Logger,
  ) {}

  async startSession(input: StartUploadInput): Promise<UploadSessionRow> {
    await this.permissions.requirePermission(input.adminId, 'cards.upload');
    const settings = await this.configService.getUploadSettings();
    if (!settings.enabled) {
      throw new ConfigurationError('Card upload locations are not configured');
    }
    if (settings.groupId !== input.uploadChatId) {
      throw new ForbiddenError('Uploads are only accepted in the configured upload group');
    }

    const existing = await this.getActiveSession(input.adminId);
    if (existing) {
      throw new ConflictError(
        'Administrator already has an active upload session',
        'شما یک فرآیند آپلود ناتمام دارید. ابتدا آن را تکمیل یا لغو کنید.',
        'ACTIVE_UPLOAD',
      );
    }

    // A cancelled or failed attempt may be retried from the same photo. A
    // completed session remains unique, protecting against duplicate updates.
    await this.db
      .deleteFrom('card_upload_sessions')
      .where('admin_id', '=', input.adminId)
      .where('source_message_id', '=', input.sourceMessageId)
      .where('status', 'in', ['cancelled', 'failed'])
      .execute();

    const id = randomUUID();
    try {
      await this.db
        .insertInto('card_upload_sessions')
        .values({
          id,
          admin_id: input.adminId,
          upload_chat_id: input.uploadChatId,
          source_message_id: input.sourceMessageId,
          file_id: input.fileId,
          file_unique_id: input.fileUniqueId,
          step: 'name',
          status: 'collecting',
          wizard_chat_id: input.wizardChatId,
          wizard_message_id: 0,
        })
        .execute();
    } catch (error) {
      this.logger.warn({ err: error, adminId: input.adminId }, 'failed to create upload session');
      throw new ConflictError(
        'An upload session already exists for this photo',
        'برای این تصویر قبلاً فرآیند آپلود آغاز شده است.',
        'UPLOAD_EXISTS',
      );
    }

    return this.requireSession(id);
  }

  async attachWizardMessage(sessionId: string, chatId: number, messageId: number): Promise<void> {
    await this.db
      .updateTable('card_upload_sessions')
      .set({ wizard_chat_id: chatId, wizard_message_id: messageId, updated_at: new Date() })
      .where('id', '=', sessionId)
      .execute();
  }

  async getSession(sessionId: string): Promise<UploadSessionRow | null> {
    const row = await this.db
      .selectFrom('card_upload_sessions')
      .selectAll()
      .where('id', '=', sessionId)
      .executeTakeFirst();
    return row ?? null;
  }

  async requireSession(sessionId: string): Promise<UploadSessionRow> {
    const session = await this.getSession(sessionId);
    if (!session) {
      throw new NotFoundError('Upload session was not found', 'فرآیند آپلود پیدا نشد.');
    }
    return session;
  }

  async getActiveSession(adminId: number): Promise<UploadSessionRow | null> {
    const row = await this.db
      .selectFrom('card_upload_sessions')
      .selectAll()
      .where('admin_id', '=', adminId)
      .where('status', 'in', ['collecting', 'awaiting_archive'])
      .orderBy('created_at', 'desc')
      .executeTakeFirst();
    return row ?? null;
  }

  async submitStep(
    sessionId: string,
    adminId: number,
    rawInput: string,
  ): Promise<UploadStepResult> {
    await this.permissions.requirePermission(adminId, 'cards.upload');

    const result = await this.db.transaction().execute(async (trx) => {
      const session = await trx
        .selectFrom('card_upload_sessions')
        .selectAll()
        .where('id', '=', sessionId)
        .where('admin_id', '=', adminId)
        .where('status', '=', 'collecting')
        .forUpdate()
        .executeTakeFirst();

      if (!session) {
        throw new ConflictError(
          'Upload session is not editable',
          'این فرآیند آپلود فعال نیست. لطفاً دوباره شروع کنید.',
          'UPLOAD_NOT_ACTIVE',
        );
      }

      let completedWizard = false;

      switch (session.step) {
        case 'name': {
          const name = validateCardName(rawInput);
          await trx
            .updateTable('card_upload_sessions')
            .set({
              name,
              normalized_name: normalizeCardName(name),
              step: 'power',
              updated_at: new Date(),
            })
            .where('id', '=', sessionId)
            .execute();
          break;
        }
        case 'power': {
          await trx
            .updateTable('card_upload_sessions')
            .set({
              power: parseCardStat(rawInput, 'قدرت'),
              step: 'stamina',
              updated_at: new Date(),
            })
            .where('id', '=', sessionId)
            .execute();
          break;
        }
        case 'stamina': {
          await trx
            .updateTable('card_upload_sessions')
            .set({
              stamina: parseCardStat(rawInput, 'استقامت'),
              step: 'agility',
              updated_at: new Date(),
            })
            .where('id', '=', sessionId)
            .execute();
          break;
        }
        case 'agility': {
          const agility = parseCardStat(rawInput, 'چابکی');
          await trx
            .updateTable('card_upload_sessions')
            .set({ agility, step: 'confirm', updated_at: new Date() })
            .where('id', '=', sessionId)
            .execute();
          completedWizard = true;
          break;
        }
        default:
          throw new ConflictError(
            'Upload session is not accepting field input',
            'این فرآیند در مرحله تأیید است.',
          );
      }

      const updated = await trx
        .selectFrom('card_upload_sessions')
        .selectAll()
        .where('id', '=', sessionId)
        .executeTakeFirstOrThrow();

      if (completedWizard) {
        const duplicates = await this.cards.findDuplicates(
          updated.name ?? '',
          updated.file_unique_id,
        );
        const ids = duplicates.map((duplicate) => duplicate.card.id);
        await trx
          .updateTable('card_upload_sessions')
          .set({
            duplicate_card_ids: ids.length > 0 ? JSON.stringify(ids) : null,
            updated_at: new Date(),
          })
          .where('id', '=', sessionId)
          .execute();
        return {
          session: {
            ...updated,
            duplicate_card_ids: ids.length > 0 ? JSON.stringify(ids) : null,
          },
          duplicates,
          completedWizard,
        };
      }

      return { session: updated, duplicates: [], completedWizard };
    });

    return result;
  }

  async getDuplicateMatches(session: UploadSessionRow): Promise<DuplicateMatch[]> {
    const ids = parseDuplicateIds(session.duplicate_card_ids);
    if (ids.length === 0) return [];
    const cards = await this.db
      .selectFrom('cards')
      .selectAll()
      .where('id', 'in', ids)
      .orderBy('id', 'asc')
      .execute();
    return this.annotateDuplicates(cards, session);
  }

  async confirm(
    sessionId: string,
    adminId: number,
    allowDuplicate: boolean,
  ): Promise<{ card: CardRow; session: UploadSessionRow }> {
    await this.permissions.requirePermission(adminId, 'cards.upload');

    const session = await this.db
      .selectFrom('card_upload_sessions')
      .selectAll()
      .where('id', '=', sessionId)
      .where('admin_id', '=', adminId)
      .executeTakeFirst();

    if (!session) {
      throw new NotFoundError('Upload session was not found', 'فرآیند آپلود پیدا نشد.');
    }
    if (session.status === 'completed' && session.card_id) {
      const card = await this.cards.requireById(session.card_id);
      return { card, session };
    }
    if (session.status !== 'collecting' || session.step !== 'confirm') {
      throw new ConflictError(
        'Upload session is not awaiting confirmation',
        'این فرآیند در مرحله تأیید نیست.',
      );
    }

    const duplicates = await this.getDuplicateMatches(session);
    if (duplicates.length > 0 && !allowDuplicate) {
      throw new ConflictError(
        'Duplicate confirmation is required',
        'این کارت با کارت‌های موجود تکراری است. برای ثبت، تأیید صریح لازم است.',
        'DUPLICATE_CONFIRM_REQUIRED',
      );
    }

    const claimed = await this.db
      .updateTable('card_upload_sessions')
      .set({ status: 'awaiting_archive', updated_at: new Date() })
      .where('id', '=', sessionId)
      .where('admin_id', '=', adminId)
      .where('status', '=', 'collecting')
      .where('step', '=', 'confirm')
      .executeTakeFirst();
    if (Number(claimed.numUpdatedRows) !== 1) {
      throw new ConflictError(
        'Upload was already being finalized',
        'این کارت در حال ثبت است. لطفاً صبر کنید.',
        'UPLOAD_CLAIMED',
      );
    }

    const settings = await this.configService.getUploadSettings();
    if (!settings.enabled || settings.archiveChannelId === null) {
      await this.markFailed(sessionId, 'archive channel is not configured');
      throw new ConfigurationError('Archive channel is not configured');
    }
    const archiveChannelId = settings.archiveChannelId;

    const uploader = await this.db
      .selectFrom('users')
      .selectAll()
      .where('telegram_id', '=', adminId)
      .executeTakeFirst();

    let archived;
    try {
      archived = await this.api.sendPhoto(archiveChannelId, session.file_id, {
        caption: this.archiveCaption(session, uploader, undefined),
        parse_mode: 'HTML',
      });
    } catch (error) {
      this.logger.error({ err: error, sessionId }, 'failed to archive card image');
      await this.db
        .updateTable('card_upload_sessions')
        .set({ status: 'collecting', updated_at: new Date() })
        .where('id', '=', sessionId)
        .where('status', '=', 'awaiting_archive')
        .execute();
      throw new ConfigurationError('Telegram archive upload failed; please retry');
    }

    try {
      const card = await this.db.transaction().execute(async (trx) => {
        const created = await this.cards.createCard(trx, {
          name: session.name ?? '',
          power: session.power ?? 0,
          stamina: session.stamina ?? 0,
          agility: session.agility ?? 0,
          imageFileId: archived.file_id,
          imageFileUniqueId: archived.file_unique_id,
          archivedChatId: archiveChannelId,
          archivedMessageId: archived.message_id,
          uploadedBy: adminId,
        });

        await trx
          .updateTable('card_upload_sessions')
          .set({
            status: 'completed',
            card_id: created.id,
            updated_at: new Date(),
          })
          .where('id', '=', sessionId)
          .where('status', '=', 'awaiting_archive')
          .execute();

        await this.permissions.writeAction(
          trx,
          adminId,
          'card.upload.confirm',
          'card',
          String(created.id),
          {
            name: created.name,
            power: created.power,
            stamina: created.stamina,
            agility: created.agility,
            duplicateIds: parseDuplicateIds(session.duplicate_card_ids),
            allowDuplicate,
          },
        );

        return created;
      });

      await this.api
        .editMessageCaption(
          archiveChannelId,
          archived.message_id,
          this.archiveCaption(session, uploader, card.id),
          { parse_mode: 'HTML' },
        )
        .catch((error: unknown) => {
          this.logger.warn(
            { err: error, cardId: card.id },
            'archived card caption could not be updated with its card ID',
          );
        });

      const finished = await this.requireSession(sessionId);
      return { card, session: finished };
    } catch (error) {
      this.logger.error({ err: error, sessionId }, 'failed to persist card after archiving');
      await this.markFailed(sessionId, 'database insert failed');
      await this.api.deleteMessage(archiveChannelId, archived.message_id).catch(() => {
        // Best-effort cleanup of an orphaned archive message.
      });
      throw error;
    }
  }

  async cancel(sessionId: string, adminId: number): Promise<UploadSessionRow> {
    await this.permissions.requirePermission(adminId, 'cards.upload');
    const result = await this.db
      .updateTable('card_upload_sessions')
      .set({ status: 'cancelled', updated_at: new Date() })
      .where('id', '=', sessionId)
      .where('admin_id', '=', adminId)
      .where('status', '=', 'collecting')
      .executeTakeFirst();
    if (Number(result.numUpdatedRows) !== 1) {
      throw new ConflictError(
        'Upload session could not be cancelled',
        'این فرآیند قابل لغو نیست یا قبلاً بسته شده است.',
        'UPLOAD_NOT_CANCELLABLE',
      );
    }
    await this.permissions.logAction(
      adminId,
      'card.upload.cancel',
      'upload_session',
      sessionId,
      null,
    );
    return this.requireSession(sessionId);
  }

  async cancelStaleSessions(olderThanMinutes = 60): Promise<number> {
    const cutoff = new Date(Date.now() - olderThanMinutes * 60_000);
    const collecting = await this.db
      .updateTable('card_upload_sessions')
      .set({ status: 'cancelled', updated_at: new Date() })
      .where('status', '=', 'collecting')
      .where('updated_at', '<', cutoff)
      .executeTakeFirst();
    const archiving = await this.db
      .updateTable('card_upload_sessions')
      .set({ status: 'failed', updated_at: new Date() })
      .where('status', '=', 'awaiting_archive')
      .where('updated_at', '<', cutoff)
      .executeTakeFirst();
    return Number(collecting.numUpdatedRows) + Number(archiving.numUpdatedRows);
  }

  private annotateDuplicates(cards: CardRow[], session: UploadSessionRow): DuplicateMatch[] {
    const normalized = session.normalized_name ?? '';
    return cards.map((card) => {
      const reasons: Array<'name' | 'file'> = [];
      if (normalized && card.normalized_name === normalized) reasons.push('name');
      if (card.image_file_unique_id === session.file_unique_id) reasons.push('file');
      return { card, reasons };
    });
  }

  private async markFailed(sessionId: string, reason: string): Promise<void> {
    await this.db
      .updateTable('card_upload_sessions')
      .set({ status: 'failed', updated_at: new Date() })
      .where('id', '=', sessionId)
      .where('status', '=', 'awaiting_archive')
      .execute();
    this.logger.error({ sessionId, reason }, 'upload session failed after archiving');
  }

  private archiveCaption(
    session: UploadSessionRow,
    uploader: UserRow | undefined,
    cardId: number | undefined,
  ): string {
    const name = this.escape(session.name ?? 'Unnamed');
    const idLine = cardId === undefined ? null : `<code>#${String(cardId).padStart(4, '0')}</code>`;
    return [
      `${BRAND_ICON} <b>${BRAND_NAME_UPPER}</b> · <code>CARD ARCHIVE</code>`,
      ...(idLine ? [idLine] : []),
      '',
      `<b>${name}</b>`,
      `⚡ POWER ${session.power ?? 0} · 🛡️ STAMINA ${session.stamina ?? 0} · 🌀 AGILITY ${session.agility ?? 0}`,
      '',
      uploader ? `Uploaded by ${this.uploaderLink(uploader)}` : 'Uploaded by staff',
      BRAND_HASHTAG,
    ].join('\n');
  }

  private uploaderLink(uploader: UserRow): string {
    const display =
      [uploader.first_name, uploader.last_name ?? ''].filter(Boolean).join(' ').trim() || 'Staff';
    const safeDisplay = this.escape(display);
    if (uploader.username) {
      return `<a href="https://t.me/${this.escape(uploader.username)}">${safeDisplay}</a>`;
    }
    return `<a href="tg://user?id=${uploader.telegram_id}">${safeDisplay}</a>`;
  }

  private escape(value: string): string {
    return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  }
}
