import type { AppConfig } from '../config/env.js';
import type { Database } from '../database/client.js';
import type { MatchRow, UserRow } from '../database/types.js';
import type { MatchNotifier, MatchView } from '../game/notifier.js';
import { assertTransition } from '../game/state-machine.js';
import { DRAFT_TOTAL_CARDS } from '../game/constants.js';
import { ConflictError, ForbiddenError, NotFoundError } from '../shared/errors.js';
import { isDuplicateKeyError } from '../shared/db-errors.js';
import type { Logger } from '../shared/logger.js';
import { addSeconds, now } from '../shared/time.js';
import type { SentMessage } from '../telegram/types.js';
import type { UserService } from './user-service.js';

export interface CreateChallengeInput {
  chat: { id: number; title: string; type: string };
  challenger: UserRow;
  threadId: number | null;
}

export interface QuickMatchInput {
  chatId: number;
  threadId: number | null;
  first: UserRow;
  second: UserRow;
}

function playerName(user: UserRow): string {
  return [user.first_name, user.last_name ?? ''].filter(Boolean).join(' ').trim() || 'Duelist';
}

function playerView(user: UserRow) {
  return { id: user.telegram_id, name: playerName(user), username: user.username };
}

export class MatchService {
  constructor(
    private readonly db: Database,
    private readonly users: UserService,
    private readonly notifier: MatchNotifier,
    private readonly config: AppConfig,
    private readonly logger: Logger,
  ) {}

  async createChallenge(input: CreateChallengeInput): Promise<MatchRow> {
    await this.users.upsertChat({
      id: input.chat.id,
      title: input.chat.title,
      type: input.chat.type,
    });

    let match: MatchRow;
    try {
      match = await this.db.transaction().execute(async (trx) => {
        const reservation = await trx
          .selectFrom('player_reservations')
          .select('user_id')
          .where('user_id', '=', input.challenger.telegram_id)
          .forUpdate()
          .executeTakeFirst();
        if (reservation) {
          throw new ConflictError(
            'Player already has an active match or queue entry',
            'شما در حال حاضر در یک مسابقه یا صف هستید. ابتدا آن را تکمیل یا لغو کنید.',
            'PLAYER_BUSY',
          );
        }

        const expiresAt = addSeconds(now(), this.config.DUEL_LOBBY_TTL_SECONDS);
        const inserted = await trx
          .insertInto('matches')
          .values({
            chat_id: input.chat.id,
            mode: 'challenge',
            state: 'WAITING_FOR_OPPONENT',
            challenger_id: input.challenger.telegram_id,
            opponent_id: null,
            message_id: null,
            message_thread_id: input.threadId,
            created_by: input.challenger.telegram_id,
            version: 0,
            accepted_at: null,
            expires_at: expiresAt,
            completed_at: null,
          })
          .executeTakeFirst();

        const matchId = Number(inserted.insertId);
        if (!matchId) throw new Error('Failed to create match');

        await trx
          .insertInto('match_participants')
          .values({
            match_id: matchId,
            user_id: input.challenger.telegram_id,
            role: 'challenger',
          })
          .execute();
        await trx
          .insertInto('player_reservations')
          .values({
            user_id: input.challenger.telegram_id,
            kind: 'match',
            match_id: matchId,
            queue_id: null,
          })
          .execute();
        await trx
          .insertInto('match_state_events')
          .values({
            match_id: matchId,
            from_state: 'NEW',
            to_state: 'WAITING_FOR_OPPONENT',
            actor_id: input.challenger.telegram_id,
            reason: 'challenge_created',
          })
          .execute();

        return trx
          .selectFrom('matches')
          .selectAll()
          .where('id', '=', matchId)
          .executeTakeFirstOrThrow();
      });
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        throw new ConflictError(
          'Player already has an active match or queue entry',
          'شما در حال حاضر در یک مسابقه یا صف هستید. ابتدا آن را تکمیل یا لغو کنید.',
          'PLAYER_BUSY',
        );
      }
      throw error;
    }

    const view = await this.loadView(match.id);
    let sent: SentMessage;
    try {
      sent = await this.notifier.sendLobby(view, input.threadId);
    } catch (error) {
      this.logger.error({ err: error, matchId: match.id }, 'failed to publish duel lobby');
      await this.discardUnpublishedMatch(match.id, input.challenger.telegram_id);
      throw new ConflictError(
        'Could not publish duel lobby',
        'ارسال پیام مسابقه ناموفق بود. لطفاً دوباره تلاش کنید.',
        'DELIVERY_FAILED',
      );
    }

    await this.db
      .updateTable('matches')
      .set({ message_id: sent.message_id, updated_at: new Date() })
      .where('id', '=', match.id)
      .execute();

    match.message_id = sent.message_id;
    return match;
  }

  async acceptMatch(matchId: number, acceptor: UserRow): Promise<MatchRow> {
    const current = now();
    let outcome: {
      match: MatchRow;
      kind: 'already' | 'expired' | 'unavailable' | 'accepted';
    };
    try {
      outcome = await this.db.transaction().execute(async (trx) => {
        const match = await trx
          .selectFrom('matches')
          .selectAll()
          .where('id', '=', matchId)
          .forUpdate()
          .executeTakeFirst();

        if (!match) {
          throw new NotFoundError('Match was not found', 'این مسابقه پیدا نشد.');
        }
        if (match.state === 'MATCH_ACCEPTED' && match.opponent_id === acceptor.telegram_id) {
          return { match, kind: 'already' as const };
        }
        if (match.state === 'EXPIRED') {
          throw new ConflictError(
            'Match has expired',
            'این مسابقه منقضی شده است.',
            'MATCH_EXPIRED',
          );
        }
        if (match.state !== 'WAITING_FOR_OPPONENT') {
          throw new ConflictError(
            'Match is not waiting for an opponent',
            'این مسابقه دیگر قابل پذیرش نیست.',
            'MATCH_UNAVAILABLE',
          );
        }
        if (match.expires_at.getTime() <= current.getTime()) {
          assertTransition('WAITING_FOR_OPPONENT', 'EXPIRED');
          await trx
            .updateTable('matches')
            .set({ state: 'EXPIRED', version: match.version + 1, updated_at: current })
            .where('id', '=', matchId)
            .where('state', '=', 'WAITING_FOR_OPPONENT')
            .execute();
          await trx.deleteFrom('player_reservations').where('match_id', '=', matchId).execute();
          await trx
            .insertInto('match_state_events')
            .values({
              match_id: matchId,
              from_state: 'WAITING_FOR_OPPONENT',
              to_state: 'EXPIRED',
              actor_id: null,
              reason: 'lobby_ttl_elapsed',
            })
            .execute();
          return { match: { ...match, state: 'EXPIRED' }, kind: 'expired' as const };
        }
        if (match.challenger_id === acceptor.telegram_id) {
          throw new ForbiddenError(
            'Challenger cannot accept their own challenge',
            'شما نمی‌توانید چالش خودتان را بپذیرید.',
            'SELF_CHALLENGE',
          );
        }

        assertTransition('WAITING_FOR_OPPONENT', 'MATCH_ACCEPTED');

        const availableCards = await trx
          .selectFrom('cards')
          .select((eb) => eb.fn.countAll<number>().as('count'))
          .where('is_active', '=', 1)
          .executeTakeFirst();
        if (Number(availableCards?.count ?? 0) < DRAFT_TOTAL_CARDS) {
          throw new ConflictError(
            `At least ${DRAFT_TOTAL_CARDS} active cards are required to start a duel`,
            'کارت فعال کافی برای شروع مسابقه وجود ندارد.',
            'NOT_ENOUGH_CARDS',
          );
        }

        const acceptorReservation = await trx
          .selectFrom('player_reservations')
          .select('user_id')
          .where('user_id', '=', acceptor.telegram_id)
          .forUpdate()
          .executeTakeFirst();
        if (acceptorReservation) {
          throw new ConflictError(
            'Acceptor already has an active match or queue entry',
            'شما در حال حاضر در یک مسابقه یا صف دیگر هستید.',
            'PLAYER_BUSY',
          );
        }

        const challengerReservation = await trx
          .selectFrom('player_reservations')
          .select('user_id')
          .where('user_id', '=', match.challenger_id)
          .where('match_id', '=', matchId)
          .executeTakeFirst();
        if (!challengerReservation) {
          assertTransition('WAITING_FOR_OPPONENT', 'CANCELLED');
          await trx
            .updateTable('matches')
            .set({ state: 'CANCELLED', version: match.version + 1, updated_at: current })
            .where('id', '=', matchId)
            .execute();
          return { match: { ...match, state: 'CANCELLED' }, kind: 'unavailable' as const };
        }

        await trx
          .insertInto('player_reservations')
          .values({
            user_id: acceptor.telegram_id,
            kind: 'match',
            match_id: matchId,
            queue_id: null,
          })
          .execute();
        await trx
          .insertInto('match_participants')
          .values({
            match_id: matchId,
            user_id: acceptor.telegram_id,
            role: 'opponent',
          })
          .execute();
        const updated = await trx
          .updateTable('matches')
          .set({
            state: 'MATCH_ACCEPTED',
            opponent_id: acceptor.telegram_id,
            accepted_at: current,
            version: match.version + 1,
            updated_at: current,
          })
          .where('id', '=', matchId)
          .where('state', '=', 'WAITING_FOR_OPPONENT')
          .executeTakeFirst();
        if (Number(updated.numUpdatedRows) !== 1) {
          throw new ConflictError(
            'Match was already accepted',
            'این مسابقه همین لحظه توسط بازیکن دیگری پذیرفته شد.',
            'MATCH_TAKEN',
          );
        }
        await trx
          .insertInto('match_state_events')
          .values({
            match_id: matchId,
            from_state: 'WAITING_FOR_OPPONENT',
            to_state: 'MATCH_ACCEPTED',
            actor_id: acceptor.telegram_id,
            reason: 'opponent_accepted',
          })
          .execute();

        return {
          match: { ...match, state: 'MATCH_ACCEPTED', opponent_id: acceptor.telegram_id },
          kind: 'accepted' as const,
        };
      });
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        throw new ConflictError(
          'Acceptor already has an active match, queue entry, or accepted this match',
          'شما در حال حاضر در یک مسابقه یا صف دیگر هستید.',
          'PLAYER_BUSY',
        );
      }
      throw error;
    }

    if (outcome.kind === 'expired') {
      await this.safeNotify(async () => {
        const view = await this.loadView(matchId);
        await this.notifier.updateExpired(view);
      }, matchId);
      throw new ConflictError('Match has expired', 'این مسابقه منقضی شده است.', 'MATCH_EXPIRED');
    }
    if (outcome.kind === 'unavailable') {
      throw new ConflictError(
        'Match is no longer available',
        'این مسابقه دیگر در دسترس نیست.',
        'MATCH_UNAVAILABLE',
      );
    }

    if (outcome.kind === 'accepted' || outcome.kind === 'already') {
      await this.safeNotify(async () => {
        const view = await this.loadView(matchId);
        await this.notifier.updateAccepted(view);
      }, matchId);
    }

    return this.requireMatch(matchId);
  }

  async cancelMatch(matchId: number, actorId: number): Promise<MatchRow> {
    const current = now();
    const match = await this.db.transaction().execute(async (trx) => {
      const locked = await trx
        .selectFrom('matches')
        .selectAll()
        .where('id', '=', matchId)
        .forUpdate()
        .executeTakeFirst();
      if (!locked) {
        throw new NotFoundError('Match was not found', 'این مسابقه پیدا نشد.');
      }
      if (locked.state !== 'WAITING_FOR_OPPONENT') {
        throw new ConflictError(
          'Only a waiting lobby can be cancelled',
          'این مسابقه دیگر قابل لغو نیست.',
          'MATCH_UNAVAILABLE',
        );
      }
      if (locked.challenger_id !== actorId) {
        throw new ForbiddenError(
          'Only the challenger can cancel this lobby',
          'فقط ایجادکننده چالش می‌تواند آن را لغو کند.',
          'NOT_CHALLENGER',
        );
      }

      assertTransition('WAITING_FOR_OPPONENT', 'CANCELLED');
      await trx
        .updateTable('matches')
        .set({
          state: 'CANCELLED',
          version: locked.version + 1,
          updated_at: current,
        })
        .where('id', '=', matchId)
        .where('state', '=', 'WAITING_FOR_OPPONENT')
        .execute();
      await trx.deleteFrom('player_reservations').where('match_id', '=', matchId).execute();
      await trx
        .insertInto('match_state_events')
        .values({
          match_id: matchId,
          from_state: 'WAITING_FOR_OPPONENT',
          to_state: 'CANCELLED',
          actor_id: actorId,
          reason: 'challenger_cancelled',
        })
        .execute();

      return { ...locked, state: 'CANCELLED' };
    });

    await this.safeNotify(async () => {
      const view = await this.loadView(matchId);
      await this.notifier.updateCancelled(view, 'challenger_cancelled');
    }, matchId);
    return match;
  }

  async expireLobbies(limit = 50): Promise<number> {
    const current = now();
    const candidates = await this.db
      .selectFrom('matches')
      .select('id')
      .where('state', '=', 'WAITING_FOR_OPPONENT')
      .where('expires_at', '<=', current)
      .orderBy('expires_at', 'asc')
      .limit(limit)
      .execute();

    let expired = 0;
    for (const candidate of candidates) {
      const didExpire = await this.db.transaction().execute(async (trx) => {
        const locked = await trx
          .selectFrom('matches')
          .selectAll()
          .where('id', '=', candidate.id)
          .forUpdate()
          .executeTakeFirst();
        if (
          !locked ||
          locked.state !== 'WAITING_FOR_OPPONENT' ||
          locked.expires_at.getTime() > current.getTime()
        ) {
          return false;
        }
        assertTransition('WAITING_FOR_OPPONENT', 'EXPIRED');
        await trx
          .updateTable('matches')
          .set({ state: 'EXPIRED', version: locked.version + 1, updated_at: current })
          .where('id', '=', candidate.id)
          .where('state', '=', 'WAITING_FOR_OPPONENT')
          .execute();
        await trx.deleteFrom('player_reservations').where('match_id', '=', candidate.id).execute();
        await trx
          .insertInto('match_state_events')
          .values({
            match_id: candidate.id,
            from_state: 'WAITING_FOR_OPPONENT',
            to_state: 'EXPIRED',
            actor_id: null,
            reason: 'lobby_ttl_elapsed',
          })
          .execute();
        return true;
      });
      if (didExpire) {
        expired += 1;
        await this.safeNotify(async () => {
          const view = await this.loadView(candidate.id);
          await this.notifier.updateExpired(view);
        }, candidate.id);
      }
    }
    return expired;
  }

  async insertAcceptedMatch(trx: Database, input: QuickMatchInput): Promise<MatchRow> {
    const current = now();
    const inserted = await trx
      .insertInto('matches')
      .values({
        chat_id: input.chatId,
        mode: 'quick',
        state: 'MATCH_ACCEPTED',
        challenger_id: input.first.telegram_id,
        opponent_id: input.second.telegram_id,
        message_id: null,
        message_thread_id: input.threadId,
        created_by: input.first.telegram_id,
        version: 1,
        accepted_at: current,
        expires_at: addSeconds(current, 86_400),
        completed_at: null,
      })
      .executeTakeFirst();
    const matchId = Number(inserted.insertId);
    if (!matchId) throw new Error('Failed to create quick match');

    await trx
      .insertInto('match_participants')
      .values([
        { match_id: matchId, user_id: input.first.telegram_id, role: 'challenger' },
        { match_id: matchId, user_id: input.second.telegram_id, role: 'opponent' },
      ])
      .execute();
    await trx
      .insertInto('match_state_events')
      .values({
        match_id: matchId,
        from_state: 'NEW',
        to_state: 'MATCH_ACCEPTED',
        actor_id: null,
        reason: 'quick_match_paired',
      })
      .execute();

    return trx
      .selectFrom('matches')
      .selectAll()
      .where('id', '=', matchId)
      .executeTakeFirstOrThrow();
  }

  async sendQuickMatchMessage(matchId: number): Promise<number> {
    const view = await this.loadView(matchId);
    const sent = await this.notifier.sendQuickMatch(view);
    await this.db
      .updateTable('matches')
      .set({ message_id: sent.message_id, updated_at: new Date() })
      .where('id', '=', matchId)
      .execute();
    return sent.message_id;
  }

  async recoverMissingMatchMessages(limit = 20): Promise<number> {
    const rows = await this.db
      .selectFrom('matches')
      .select(['id'])
      .where('state', '=', 'MATCH_ACCEPTED')
      .where('message_id', 'is', null)
      .orderBy('created_at', 'asc')
      .limit(limit)
      .execute();
    let recovered = 0;
    for (const row of rows) {
      try {
        await this.sendQuickMatchMessage(row.id);
        recovered += 1;
      } catch (error) {
        this.logger.error({ err: error, matchId: row.id }, 'failed to recover match message');
      }
    }
    return recovered;
  }

  async loadView(matchId: number): Promise<MatchView> {
    const match = await this.requireMatch(matchId);
    const challenger = await this.users.getUser(match.challenger_id);
    if (!challenger) {
      throw new NotFoundError('Challenger profile is missing');
    }
    const opponent = match.opponent_id
      ? ((await this.users.getUser(match.opponent_id)) ?? null)
      : null;
    return {
      matchId: match.id,
      mode: match.mode,
      state: match.state,
      chatId: match.chat_id,
      messageId: match.message_id,
      threadId: match.message_thread_id,
      challenger: playerView(challenger),
      opponent: opponent ? playerView(opponent) : null,
    };
  }

  async requireMatch(matchId: number): Promise<MatchRow> {
    const match = await this.db
      .selectFrom('matches')
      .selectAll()
      .where('id', '=', matchId)
      .executeTakeFirst();
    if (!match) throw new NotFoundError('Match was not found', 'این مسابقه پیدا نشد.');
    return match;
  }

  private async safeNotify(operation: () => Promise<void>, matchId: number): Promise<void> {
    try {
      await operation();
    } catch (error) {
      this.logger.error({ err: error, matchId }, 'failed to update match message');
    }
  }

  private async discardUnpublishedMatch(matchId: number, challengerId: number): Promise<void> {
    await this.db.transaction().execute(async (trx) => {
      await trx
        .updateTable('matches')
        .set({ state: 'CANCELLED', updated_at: new Date() })
        .where('id', '=', matchId)
        .execute();
      await trx.deleteFrom('player_reservations').where('match_id', '=', matchId).execute();
      await trx
        .insertInto('match_state_events')
        .values({
          match_id: matchId,
          from_state: 'WAITING_FOR_OPPONENT',
          to_state: 'CANCELLED',
          actor_id: challengerId,
          reason: 'message_delivery_failed',
        })
        .execute();
    });
  }
}
