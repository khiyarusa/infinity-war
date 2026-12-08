import type { Database } from '../database/client.js';
import type { QueueRow, UserRow } from '../database/types.js';
import type { MatchNotifier } from '../game/notifier.js';
import { isDuplicateKeyError } from '../shared/db-errors.js';
import { ConflictError, NotFoundError } from '../shared/errors.js';
import type { Logger } from '../shared/logger.js';
import type { DraftService } from './draft-service.js';
import type { MatchService } from './match-service.js';
import type { UserService } from './user-service.js';
import { DRAFT_TOTAL_CARDS } from '../game/constants.js';

export interface JoinQueueInput {
  chat: { id: number; title: string; type: string };
  user: UserRow;
  threadId: number | null;
}

export interface QueuedMatch {
  matchId: number;
  chatId: number;
  messageIds: number[];
}

function nameOf(user: UserRow): string {
  return [user.first_name, user.last_name ?? ''].filter(Boolean).join(' ').trim() || 'Duelist';
}

export class MatchmakingService {
  constructor(
    private readonly db: Database,
    private readonly users: UserService,
    private readonly matches: MatchService,
    private readonly draft: DraftService,
    private readonly notifier: MatchNotifier,
    private readonly logger: Logger,
  ) {}

  async joinQueue(input: JoinQueueInput): Promise<QueueRow> {
    await this.users.upsertChat({
      id: input.chat.id,
      title: input.chat.title,
      type: input.chat.type,
    });

    let queueRow: QueueRow;
    try {
      queueRow = await this.db.transaction().execute(async (trx) => {
        const reservation = await trx
          .selectFrom('player_reservations')
          .select('user_id')
          .where('user_id', '=', input.user.telegram_id)
          .forUpdate()
          .executeTakeFirst();
        if (reservation) {
          throw new ConflictError(
            'Player is already in a match or queue',
            'شما در حال حاضر در یک مسابقه یا صف هستید.',
            'PLAYER_BUSY',
          );
        }

        const inserted = await trx
          .insertInto('matchmaking_queue')
          .values({
            chat_id: input.chat.id,
            user_id: input.user.telegram_id,
            message_id: null,
            thread_id: input.threadId,
          })
          .executeTakeFirst();
        const queueId = Number(inserted.insertId);
        if (!queueId) throw new Error('Failed to create queue entry');

        await trx
          .insertInto('player_reservations')
          .values({
            user_id: input.user.telegram_id,
            kind: 'queue',
            match_id: null,
            queue_id: queueId,
          })
          .execute();

        return trx
          .selectFrom('matchmaking_queue')
          .selectAll()
          .where('id', '=', queueId)
          .executeTakeFirstOrThrow();
      });
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        throw new ConflictError(
          'Player is already in a match or queue',
          'شما در حال حاضر در یک مسابقه یا صف هستید.',
          'PLAYER_BUSY',
        );
      }
      throw error;
    }

    try {
      const sent = await this.notifier.sendQueueStatus(
        input.chat.id,
        { id: input.user.telegram_id, name: nameOf(input.user) },
        input.threadId,
      );
      await this.db
        .updateTable('matchmaking_queue')
        .set({ message_id: sent.message_id })
        .where('id', '=', queueRow.id)
        .execute();
      queueRow.message_id = sent.message_id;
    } catch (error) {
      this.logger.warn(
        { err: error, queueId: queueRow.id },
        'failed to publish queue status message; queue entry remains active',
      );
    }

    return queueRow;
  }

  async leaveQueue(userId: number, chatId?: number): Promise<QueueRow> {
    const queueRow = await this.db.transaction().execute(async (trx) => {
      const row = await trx
        .selectFrom('matchmaking_queue')
        .selectAll()
        .where('user_id', '=', userId)
        .forUpdate()
        .executeTakeFirst();
      if (!row) {
        throw new NotFoundError('Player is not in a matchmaking queue', 'شما در صف مسابقه نیستید.');
      }
      if (chatId !== undefined && row.chat_id !== chatId) {
        throw new ConflictError(
          'Queue entry belongs to another chat',
          'این صف متعلق به گروه دیگری است.',
        );
      }
      await trx.deleteFrom('matchmaking_queue').where('id', '=', row.id).execute();
      return row;
    });

    if (queueRow.message_id) {
      try {
        await this.notifier.updateQueueLeft(queueRow.chat_id, queueRow.message_id);
      } catch (error) {
        this.logger.warn(
          { err: error, queueId: queueRow.id },
          'failed to update queue message after leaving',
        );
      }
    }
    return queueRow;
  }

  async getQueueEntry(userId: number): Promise<QueueRow | null> {
    const row = await this.db
      .selectFrom('matchmaking_queue')
      .selectAll()
      .where('user_id', '=', userId)
      .executeTakeFirst();
    return row ?? null;
  }

  async processAllQueues(): Promise<QueuedMatch[]> {
    const chats = await this.db
      .selectFrom('matchmaking_queue')
      .select('chat_id')
      .distinct()
      .execute();
    const paired: QueuedMatch[] = [];
    for (const chat of chats) {
      try {
        const match = await this.processQueueForChat(chat.chat_id);
        if (match) paired.push(match);
      } catch (error) {
        this.logger.error({ err: error, chatId: chat.chat_id }, 'queue matching failed');
      }
    }
    return paired;
  }

  async processQueueForChat(chatId: number): Promise<QueuedMatch | null> {
    const result = await this.db.transaction().execute(async (trx) => {
      const candidates = await trx
        .selectFrom('matchmaking_queue')
        .selectAll()
        .where('chat_id', '=', chatId)
        .orderBy('created_at', 'asc')
        .limit(2)
        .forUpdate()
        .execute();

      if (candidates.length < 2) return null;
      const first = candidates[0];
      const second = candidates[1];
      if (!first || !second || first.user_id === second.user_id) return null;

      const reservations = await trx
        .selectFrom('player_reservations')
        .selectAll()
        .where('user_id', 'in', [first.user_id, second.user_id])
        .forUpdate()
        .execute();
      const firstReservation = reservations.find((row) => row.user_id === first.user_id);
      const secondReservation = reservations.find((row) => row.user_id === second.user_id);
      if (
        !firstReservation ||
        !secondReservation ||
        firstReservation.kind !== 'queue' ||
        secondReservation.kind !== 'queue' ||
        firstReservation.queue_id !== first.id ||
        secondReservation.queue_id !== second.id
      ) {
        return null;
      }

      const availableCards = await trx
        .selectFrom('cards')
        .select((eb) => eb.fn.countAll<number>().as('count'))
        .where('is_active', '=', 1)
        .executeTakeFirst();
      if (Number(availableCards?.count ?? 0) < DRAFT_TOTAL_CARDS) {
        return null;
      }

      const users = await trx
        .selectFrom('users')
        .selectAll()
        .where('telegram_id', 'in', [first.user_id, second.user_id])
        .execute();
      const firstUser = users.find((user) => user.telegram_id === first.user_id);
      const secondUser = users.find((user) => user.telegram_id === second.user_id);
      if (!firstUser || !secondUser) return null;

      const match = await this.matches.insertAcceptedMatch(trx, {
        chatId,
        threadId: first.thread_id ?? null,
        first: firstUser,
        second: secondUser,
      });

      await trx
        .updateTable('player_reservations')
        .set({ kind: 'match', match_id: match.id, queue_id: null })
        .where('user_id', '=', first.user_id)
        .execute();
      await trx
        .updateTable('player_reservations')
        .set({ kind: 'match', match_id: match.id, queue_id: null })
        .where('user_id', '=', second.user_id)
        .execute();
      await trx.deleteFrom('matchmaking_queue').where('id', 'in', [first.id, second.id]).execute();

      return {
        matchId: match.id,
        chatId,
        messageIds: [first.message_id, second.message_id].filter(
          (id): id is number => typeof id === 'number',
        ),
      };
    });

    if (!result) return null;

    for (const messageId of result.messageIds) {
      try {
        await this.notifier.updateQueueMatched(result.chatId, messageId, result.matchId);
      } catch (error) {
        this.logger.warn(
          { err: error, matchId: result.matchId, messageId },
          'failed to update a queue message after pairing',
        );
      }
    }

    try {
      await this.draft.startMatch(result.matchId);
    } catch (error) {
      this.logger.error(
        { err: error, matchId: result.matchId },
        'failed to initialize quick match draft; recovery sweep will retry',
      );
    }

    return result;
  }

  async countQueued(): Promise<number> {
    const row = await this.db
      .selectFrom('matchmaking_queue')
      .select((eb) => eb.fn.countAll<number>().as('count'))
      .executeTakeFirst();
    return Number(row?.count ?? 0);
  }
}
