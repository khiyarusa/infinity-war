import { sql } from 'kysely';
import type { AppConfig } from '../config/env.js';
import type { Database } from '../database/client.js';
import type { PermissionService } from './permission-service.js';
import { ConflictError } from '../shared/errors.js';
import type { Logger } from '../shared/logger.js';
import type { TelegramApi } from '../telegram/types.js';

export interface ResetPreview {
  users: number;
  cards: number;
  matches: number;
  uploadSessions: number;
  activeMatches: number;
  admins: number;
}

export interface ResetSummary {
  usersDeleted: number;
  cardsDeleted: number;
  matchesDeleted: number;
  uploadSessionsDeleted: number;
  archiveMessages: number;
  adminsPreserved: number;
}

interface ArchivedCard {
  archived_chat_id: number;
  archived_message_id: number;
}

const ACTIVE_STATES = [
  'WAITING_FOR_OPPONENT',
  'MATCH_ACCEPTED',
  'CARD_DRAFT',
  'READY_FOR_BATTLE',
  'PREPARING',
  'ACTIVE',
] as const;

/**
 * Wipes every player, card, match, and draft row while keeping the schema,
 * role catalog, active administrators, bot configuration, and update dedupe.
 *
 * The operation is guarded by owner permission, refuses to run while a match is
 * active, and runs all deletes in one transaction. Archive-channel messages are
 * removed only after the transaction commits, so a failed reset never deletes
 * media that still has a database row.
 */
export class DatabaseResetService {
  constructor(
    private readonly db: Database,
    private readonly permissions: PermissionService,
    private readonly config: AppConfig,
    private readonly api: TelegramApi,
    private readonly logger: Logger,
  ) {}

  async getSummary(): Promise<ResetPreview> {
    const [users, cards, matches, uploadSessions, activeMatches, admins] = await Promise.all([
      this.count('users'),
      this.count('cards'),
      this.count('matches'),
      this.count('card_upload_sessions'),
      this.db
        .selectFrom('matches')
        .select((eb) => eb.fn.countAll<number>().as('count'))
        .where('state', 'in', [...ACTIVE_STATES])
        .executeTakeFirst()
        .then((row) => Number(row?.count ?? 0)),
      this.db
        .selectFrom('user_roles as ur')
        .innerJoin('roles as r', 'r.id', 'ur.role_id')
        .select('ur.user_id')
        .where('r.code', 'in', ['owner', 'admin'])
        .execute()
        .then((rows) => new Set(rows.map((row) => row.user_id)).size),
    ]);
    return { users, cards, matches, uploadSessions, activeMatches, admins };
  }

  async reset(actorId: number): Promise<ResetSummary> {
    await this.permissions.requireOwner(actorId);

    const summary = await this.getSummary();
    if (summary.activeMatches > 0) {
      throw new ConflictError(
        'Active matches must finish before the database can be reset.',
        'یک یا چند مسابقه فعال وجود دارد. ابتدا مسابقات را تمام یا لغو کنید و دوباره تلاش کنید.',
        'ACTIVE_MATCHES',
      );
    }

    const adminIds = await this.adminUserIds(actorId);
    const preservedAdminIds = await this.db
      .selectFrom('users')
      .select('telegram_id')
      .where('telegram_id', 'in', adminIds)
      .execute()
      .then((rows) => rows.map((row) => row.telegram_id));
    const preservedUsers = preservedAdminIds.length;
    const archivedCards = await this.db
      .selectFrom('cards')
      .select(['archived_chat_id', 'archived_message_id'])
      .execute();

    const result = await this.db.transaction().execute(async (trx) => {
      await trx.deleteFrom('battle_rounds').execute();
      await trx.deleteFrom('battle_results').execute();
      await trx.deleteFrom('player_rating_history').execute();
      await trx.deleteFrom('xp_transactions').execute();
      await trx.deleteFrom('auction_bids').execute();
      await trx.deleteFrom('match_card_transactions').execute();
      await trx.deleteFrom('match_cards').execute();
      await trx.deleteFrom('match_claims').execute();
      await trx.deleteFrom('match_deck').execute();
      await trx.deleteFrom('auctions').execute();
      await trx.deleteFrom('match_budgets').execute();
      await trx.deleteFrom('match_state_events').execute();
      await trx.deleteFrom('player_reservations').execute();
      await trx.deleteFrom('match_participants').execute();
      await trx.deleteFrom('matchmaking_queue').execute();
      await trx.deleteFrom('matches').execute();
      await trx.deleteFrom('card_upload_sessions').execute();
      await trx.deleteFrom('cards').execute();
      await trx.deleteFrom('telegram_chats').execute();
      await trx.deleteFrom('admin_flows').execute();
      await trx.deleteFrom('admin_actions').execute();
      await trx.deleteFrom('player_profiles').execute();

      if (adminIds.length > 0) {
        await trx.deleteFrom('user_roles').where('user_id', 'not in', adminIds).execute();
        await trx.deleteFrom('users').where('telegram_id', 'not in', adminIds).execute();
        for (const userId of preservedAdminIds) {
          await sql`
            INSERT IGNORE INTO player_profiles (user_id) VALUES (${userId})
          `.execute(trx);
        }
      } else {
        await trx.deleteFrom('user_roles').execute();
        await trx.deleteFrom('users').execute();
      }

      await trx.updateTable('counters').set({ next_value: 1, updated_at: new Date() }).execute();

      return {
        usersDeleted: summary.users - preservedUsers,
        cardsDeleted: summary.cards,
        matchesDeleted: summary.matches,
        uploadSessionsDeleted: summary.uploadSessions,
        archiveMessages: archivedCards.length,
        adminsPreserved: preservedUsers,
      } satisfies ResetSummary;
    });

    await this.permissions.syncConfiguredAdmins();
    await this.permissions.logAction(actorId, 'database.reset', 'database', null, {
      ...result,
      archiveMessages: archivedCards.length,
    });
    await this.deleteArchiveMessages(archivedCards);

    this.logger.warn({ actorId, ...result }, 'game database reset completed');
    return result;
  }

  private async adminUserIds(actorId: number): Promise<number[]> {
    const rows = await this.db
      .selectFrom('user_roles as ur')
      .innerJoin('roles as r', 'r.id', 'ur.role_id')
      .select('ur.user_id')
      .where('r.code', 'in', ['owner', 'admin'])
      .execute();
    const ids = new Set(rows.map((row) => row.user_id));
    ids.add(actorId);
    if (this.config.OWNER_TELEGRAM_ID) ids.add(this.config.OWNER_TELEGRAM_ID);
    for (const adminId of this.config.ADMIN_TELEGRAM_IDS) ids.add(adminId);
    return [...ids];
  }

  private async deleteArchiveMessages(cards: ArchivedCard[]): Promise<void> {
    // Telegram rate limits make a bulk purge noisy; reset normally has a small
    // catalog. Delete in small batches and never fail the database reset because
    // an old archive message was already removed manually.
    const batchSize = 10;
    for (let index = 0; index < cards.length; index += batchSize) {
      const batch = cards.slice(index, index + batchSize);
      const outcomes = await Promise.allSettled(
        batch.map((card) =>
          this.api.deleteMessage(card.archived_chat_id, card.archived_message_id),
        ),
      );
      for (const outcome of outcomes) {
        if (outcome.status === 'rejected') {
          this.logger.warn({ err: outcome.reason }, 'archive message cleanup failed during reset');
        }
      }
    }
  }

  private async count(
    table: 'users' | 'cards' | 'matches' | 'card_upload_sessions',
  ): Promise<number> {
    const row = await this.db
      .selectFrom(table)
      .select((eb) => eb.fn.countAll<number>().as('count'))
      .executeTakeFirst();
    return Number(row?.count ?? 0);
  }
}
