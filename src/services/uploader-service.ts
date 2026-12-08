import type { Database } from '../database/client.js';
import type { UserRow } from '../database/types.js';
import type { CardPage, CardService } from './card-service.js';
import type { PermissionService, RoleCode } from './permission-service.js';
import { NotFoundError, ValidationError } from '../shared/errors.js';
import type { Logger } from '../shared/logger.js';

export interface UploaderSummary {
  user: UserRow;
  roles: RoleCode[];
  hasUploaderRole: boolean;
  totalCards: number;
  activeCards: number;
}

export interface UploaderDetail extends UploaderSummary {
  usedCards: number;
  inactiveCards: number;
}

export interface PurgeResult {
  userId: number;
  deletedCards: number;
  deactivatedCards: number;
  totalCards: number;
}

function displayName(user: UserRow): string {
  return [user.first_name, user.last_name ?? ''].filter(Boolean).join(' ').trim() || 'Duelist';
}

export class UploaderService {
  constructor(
    private readonly db: Database,
    private readonly permissions: PermissionService,
    private readonly cards: CardService,
    private readonly logger: Logger,
  ) {}

  async listUploaders(): Promise<UploaderSummary[]> {
    const roleRows = await this.db
      .selectFrom('user_roles as ur')
      .innerJoin('roles as r', 'r.id', 'ur.role_id')
      .select('ur.user_id')
      .where('r.code', '=', 'uploader')
      .execute();
    const cardRows = await this.db
      .selectFrom('cards')
      .select('uploaded_by')
      .distinct()
      .where('uploaded_by', 'is not', null)
      .execute();
    const ids = [
      ...new Set([
        ...roleRows.map((row) => row.user_id),
        ...cardRows.map((row) => row.uploaded_by).filter((id): id is number => id !== null),
      ]),
    ];
    if (ids.length === 0) return [];

    const [users, roleCodes, counts] = await Promise.all([
      this.db.selectFrom('users').selectAll().where('telegram_id', 'in', ids).execute(),
      this.db
        .selectFrom('user_roles as ur')
        .innerJoin('roles as r', 'r.id', 'ur.role_id')
        .select(['ur.user_id', 'r.code'])
        .where('ur.user_id', 'in', ids)
        .execute(),
      this.db
        .selectFrom('cards')
        .select(['uploaded_by', 'is_active'])
        .select((eb) => eb.fn.countAll<number>().as('count'))
        .where('uploaded_by', 'in', ids)
        .groupBy(['uploaded_by', 'is_active'])
        .execute(),
    ]);

    const rolesByUser = new Map<number, RoleCode[]>();
    for (const row of roleCodes) {
      const current = rolesByUser.get(row.user_id) ?? [];
      current.push(row.code as RoleCode);
      rolesByUser.set(row.user_id, current);
    }
    const totalByUser = new Map<number, number>();
    const activeByUser = new Map<number, number>();
    for (const row of counts) {
      if (row.uploaded_by === null) continue;
      const amount = Number(row.count);
      totalByUser.set(row.uploaded_by, (totalByUser.get(row.uploaded_by) ?? 0) + amount);
      if (row.is_active === 1) {
        activeByUser.set(row.uploaded_by, (activeByUser.get(row.uploaded_by) ?? 0) + amount);
      }
    }

    return users
      .map((user) => {
        const roles = rolesByUser.get(user.telegram_id) ?? [];
        return {
          user,
          roles,
          hasUploaderRole: roles.includes('uploader'),
          totalCards: totalByUser.get(user.telegram_id) ?? 0,
          activeCards: activeByUser.get(user.telegram_id) ?? 0,
        };
      })
      .filter(
        (entry) =>
          entry.hasUploaderRole ||
          (!entry.roles.includes('owner') && !entry.roles.includes('admin')),
      )
      .sort((left, right) => displayName(left.user).localeCompare(displayName(right.user), 'fa'));
  }

  async getDetail(userId: number, allowAny = false): Promise<UploaderDetail> {
    const user = await this.db
      .selectFrom('users')
      .selectAll()
      .where('telegram_id', '=', userId)
      .executeTakeFirst();
    if (!user) {
      throw new NotFoundError('Uploader user was not found.');
    }
    const roles = await this.permissions.getRoleCodes(userId);
    const counts = await this.cardCounts(userId);
    if (!allowAny && !roles.includes('uploader') && counts.total === 0) {
      throw new NotFoundError('User is not an uploader and has no uploaded cards.');
    }
    const used = await this.usedCardIds(userId);
    return {
      user,
      roles,
      hasUploaderRole: roles.includes('uploader'),
      totalCards: counts.total,
      activeCards: counts.active,
      usedCards: used.size,
      inactiveCards: counts.total - counts.active,
    };
  }

  async resolveIdentifier(rawInput: string): Promise<UserRow> {
    const tokens = rawInput.trim().split(/\s+/).filter(Boolean);
    if (tokens.length === 0 || tokens.length > 2) {
      throw new ValidationError(
        'Expected a numeric ID, a username, or both.',
        'شناسه عددی یا @نام‌کاربری را ارسال کنید.',
      );
    }

    let numericId: number | null = null;
    let username: string | null = null;
    for (const token of tokens) {
      if (/^\d{1,20}$/.test(token)) {
        const parsed = Number(token);
        if (!Number.isSafeInteger(parsed)) {
          throw new ValidationError(
            'Telegram ID is outside the safe range.',
            'شناسه تلگرام نامعتبر است.',
          );
        }
        numericId = parsed;
      } else if (/^@?[A-Za-z0-9_]{4,32}$/.test(token)) {
        username = token.replace(/^@/, '');
      } else {
        throw new ValidationError(
          'Invalid Telegram ID or username.',
          'شناسه یا نام‌کاربری نامعتبر است.',
        );
      }
    }

    const byId = numericId
      ? await this.db
          .selectFrom('users')
          .selectAll()
          .where('telegram_id', '=', numericId)
          .executeTakeFirst()
      : undefined;
    const byUsername = username
      ? await this.db
          .selectFrom('users')
          .selectAll()
          .where('username', '=', username)
          .executeTakeFirst()
      : undefined;

    if (numericId && username) {
      if (!byId || !byUsername || byId.telegram_id !== byUsername.telegram_id) {
        throw new NotFoundError(
          'The numeric ID and username do not identify the same registered user.',
          'این شناسه عددی و نام‌کاربری به یک کاربر یکسان تعلق ندارند.',
        );
      }
      if ((byId.username ?? '').toLowerCase() !== username.toLowerCase()) {
        throw new ValidationError(
          'The username does not match the numeric ID.',
          'نام‌کاربری با شناسه عددی مطابقت ندارد.',
        );
      }
      return byId;
    }
    if (byId) return byId;
    if (byUsername) return byUsername;

    throw new NotFoundError(
      'The user has not started the bot.',
      'کاربر پیدا نشد. کاربر باید ابتدا ربات را با /start استارت کند.',
    );
  }

  async addUploader(actorId: number, targetId: number): Promise<UploaderDetail> {
    await this.permissions.requirePermission(actorId, 'uploaders.manage');
    const role = await this.requireRole('uploader');
    const target = await this.db
      .selectFrom('users')
      .selectAll()
      .where('telegram_id', '=', targetId)
      .executeTakeFirst();
    if (!target) {
      throw new NotFoundError(
        'Target user has not started the bot.',
        'کاربر باید ابتدا ربات را با /start استارت کند.',
      );
    }
    await this.db.transaction().execute(async (trx) => {
      await trx
        .insertInto('user_roles')
        .values({ user_id: targetId, role_id: role.id, granted_by: actorId })
        .ignore()
        .execute();
      await this.permissions.writeAction(trx, actorId, 'uploader.add', 'user', String(targetId), {
        username: target.username,
      });
    });
    return this.getDetail(targetId);
  }

  async removeUploader(
    actorId: number,
    targetId: number,
  ): Promise<{ user: UserRow; detail: UploaderDetail | null }> {
    await this.permissions.requirePermission(actorId, 'uploaders.manage');
    const role = await this.requireRole('uploader');
    const target = await this.db
      .selectFrom('users')
      .selectAll()
      .where('telegram_id', '=', targetId)
      .executeTakeFirst();
    if (!target) {
      throw new NotFoundError('Target user has not started the bot.', 'کاربر پیدا نشد.');
    }
    await this.db.transaction().execute(async (trx) => {
      const removed = await trx
        .deleteFrom('user_roles')
        .where('user_id', '=', targetId)
        .where('role_id', '=', role.id)
        .executeTakeFirst();
      if (Number(removed.numDeletedRows) === 0) {
        throw new NotFoundError('Target user is not an uploader.', 'این کاربر نقش آپلودر ندارد.');
      }
      await this.permissions.writeAction(
        trx,
        actorId,
        'uploader.remove',
        'user',
        String(targetId),
        { username: target.username },
      );
    });
    const detail = await this.getDetail(targetId).catch(() => null);
    return { user: target, detail };
  }

  async deleteUploadedCards(actorId: number, targetId: number): Promise<PurgeResult> {
    await this.permissions.requirePermission(actorId, 'uploaders.manage');
    const result = await this.db.transaction().execute(async (trx) => {
      const cards = await trx
        .selectFrom('cards')
        .select(['id'])
        .where('uploaded_by', '=', targetId)
        .forUpdate()
        .execute();
      const cardIds = cards.map((card) => card.id);
      if (cardIds.length === 0) {
        return { deletedCards: 0, deactivatedCards: 0, totalCards: 0 };
      }

      const [deckRows, matchCardRows, auctionRows, transactionRows] = await Promise.all([
        trx
          .selectFrom('match_deck')
          .select('card_id')
          .distinct()
          .where('card_id', 'in', cardIds)
          .execute(),
        trx
          .selectFrom('match_cards')
          .select('card_id')
          .distinct()
          .where('card_id', 'in', cardIds)
          .execute(),
        trx
          .selectFrom('auctions')
          .select('card_id')
          .distinct()
          .where('card_id', 'in', cardIds)
          .execute(),
        trx
          .selectFrom('match_card_transactions')
          .select('card_id')
          .distinct()
          .where('card_id', 'in', cardIds)
          .execute(),
      ]);
      const used = new Set<number>(
        [...deckRows, ...matchCardRows, ...auctionRows, ...transactionRows].map(
          (row) => row.card_id,
        ),
      );
      const deletable = cardIds.filter((id) => !used.has(id));
      const retained = cardIds.filter((id) => used.has(id));

      if (retained.length > 0) {
        await trx
          .updateTable('cards')
          .set({ is_active: 0, updated_at: new Date() })
          .where('id', 'in', retained)
          .execute();
      }
      if (deletable.length > 0) {
        await trx.deleteFrom('cards').where('id', 'in', deletable).execute();
      }
      await this.permissions.writeAction(
        trx,
        actorId,
        'uploader.cards.purge',
        'user',
        String(targetId),
        {
          deletedCards: deletable.length,
          deactivatedCards: retained.length,
        },
      );
      return {
        deletedCards: deletable.length,
        deactivatedCards: retained.length,
        totalCards: cardIds.length,
      };
    });
    this.logger.info({ actorId, targetId, ...result }, 'uploader card purge completed');
    return { userId: targetId, ...result };
  }

  listCards(userId: number, page = 0, pageSize = 5): Promise<CardPage> {
    return this.cards.listByUploader(userId, page, pageSize);
  }

  private async cardCounts(userId: number): Promise<{ total: number; active: number }> {
    const rows = await this.db
      .selectFrom('cards')
      .select(['is_active'])
      .select((eb) => eb.fn.countAll<number>().as('count'))
      .where('uploaded_by', '=', userId)
      .groupBy('is_active')
      .execute();
    let total = 0;
    let active = 0;
    for (const row of rows) {
      const amount = Number(row.count);
      total += amount;
      if (row.is_active === 1) active += amount;
    }
    return { total, active };
  }

  private async usedCardIds(userId: number): Promise<Set<number>> {
    const cardRows = await this.db
      .selectFrom('cards')
      .select('id')
      .where('uploaded_by', '=', userId)
      .execute();
    const ids = cardRows.map((row) => row.id);
    if (ids.length === 0) return new Set();
    const [deckRows, matchCardRows, auctionRows, transactionRows] = await Promise.all([
      this.db
        .selectFrom('match_deck')
        .select('card_id')
        .distinct()
        .where('card_id', 'in', ids)
        .execute(),
      this.db
        .selectFrom('match_cards')
        .select('card_id')
        .distinct()
        .where('card_id', 'in', ids)
        .execute(),
      this.db
        .selectFrom('auctions')
        .select('card_id')
        .distinct()
        .where('card_id', 'in', ids)
        .execute(),
      this.db
        .selectFrom('match_card_transactions')
        .select('card_id')
        .distinct()
        .where('card_id', 'in', ids)
        .execute(),
    ]);
    return new Set(
      [...deckRows, ...matchCardRows, ...auctionRows, ...transactionRows].map((row) => row.card_id),
    );
  }

  private async requireRole(code: 'uploader'): Promise<{ id: number }> {
    const role = await this.db
      .selectFrom('roles')
      .select('id')
      .where('code', '=', code)
      .executeTakeFirst();
    if (!role) throw new Error(`Role ${code} is missing from the database seed`);
    return role;
  }
}
