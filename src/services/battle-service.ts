import type { AppConfig } from '../config/env.js';
import type { Database } from '../database/client.js';
import type { BattleRoundRow, MatchRow, UserRow } from '../database/types.js';
import { resolveBattle } from '../game/battle-engine.js';
import type { BattleInput } from '../game/battle-types.js';
import type {
  BattleLineup,
  BattleReport,
  BattleReportPlayer,
  BattleReportRound,
} from '../game/battle-report.js';
import type { CombatProfile } from '../game/battle-ruleset.js';
import { BATTLE_RULESET_VERSION } from '../game/battle-ruleset.js';
import type { MatchNotifier } from '../game/notifier.js';
import type { DraftPanelContent } from '../game/draft-types.js';
import { applyProgression, type ProgressionState } from '../game/progression.js';
import { applyRatingResult } from '../game/rating.js';
import { assertTransition } from '../game/state-machine.js';
import { ConflictError, ForbiddenError, NotFoundError } from '../shared/errors.js';
import type { Logger } from '../shared/logger.js';
import { addSeconds, now } from '../shared/time.js';
import { telegramErrorDescription } from '../telegram/grammy-api.js';
import { renderBattleIntro, renderBattleResult } from '../views/battle.js';

const PANEL_LOCK_SECONDS = 15;
const MISSING_MESSAGE = /message to edit not found|MESSAGE_ID_INVALID|message can't be edited/i;

export interface BattleStartResult {
  match: MatchRow;
}

export interface BattleFinalizeResult {
  resultId: number;
  match: MatchRow;
}

function playerName(user: UserRow): string {
  return [user.first_name, user.last_name ?? ''].filter(Boolean).join(' ').trim() || 'Duelist';
}

function assertParticipant(match: MatchRow, userId: number): void {
  if (match.challenger_id !== userId && match.opponent_id !== userId) {
    throw new ForbiddenError(
      'You are not a participant in this battle',
      undefined,
      'NOT_PARTICIPANT',
    );
  }
}

export class BattleService {
  constructor(
    private readonly db: Database,
    private readonly notifier: MatchNotifier,
    private readonly config: AppConfig,
    private readonly logger: Logger,
  ) {}

  async startBattle(matchId: number, userId: number): Promise<BattleStartResult> {
    const match = await this.db.transaction().execute(async (trx) => {
      const locked = await trx
        .selectFrom('matches')
        .selectAll()
        .where('id', '=', matchId)
        .forUpdate()
        .executeTakeFirst();
      if (!locked) throw new NotFoundError('Match was not found');
      if (locked.state !== 'READY_FOR_BATTLE') {
        throw new ConflictError('Battle cannot start yet', undefined, 'MATCH_NOT_READY');
      }
      assertParticipant(locked, userId);
      if (!locked.opponent_id) {
        throw new ConflictError('Battle requires two participants', undefined, 'MATCH_NOT_READY');
      }

      const existing = await trx
        .selectFrom('battle_results')
        .select('id')
        .where('match_id', '=', matchId)
        .executeTakeFirst();
      if (existing) {
        throw new ConflictError('Battle has already been resolved', undefined, 'BATTLE_COMPLETED');
      }

      const input = await this.buildBattleInput(trx as Database, locked);
      resolveBattle(input);

      const startedAt = now();
      assertTransition('READY_FOR_BATTLE', 'ACTIVE');
      const updated = await trx
        .updateTable('matches')
        .set({
          state: 'ACTIVE',
          battle_started_at: startedAt,
          version: locked.version + 1,
          updated_at: startedAt,
        })
        .where('id', '=', matchId)
        .where('state', '=', 'READY_FOR_BATTLE')
        .executeTakeFirst();
      if (Number(updated.numUpdatedRows) !== 1) {
        throw new ConflictError('Battle state changed concurrently', undefined, 'MATCH_NOT_READY');
      }
      await trx
        .insertInto('match_state_events')
        .values({
          match_id: matchId,
          from_state: 'READY_FOR_BATTLE',
          to_state: 'ACTIVE',
          actor_id: userId,
          reason: 'battle_started',
        })
        .execute();

      return trx
        .selectFrom('matches')
        .selectAll()
        .where('id', '=', matchId)
        .executeTakeFirstOrThrow();
    });

    await this.renderIntro(matchId).catch((error: unknown) => {
      this.logger.error({ err: error, matchId }, 'failed to render battle intro');
    });
    return { match };
  }

  async finalizeMatch(matchId: number): Promise<BattleFinalizeResult | null> {
    const finalized = await this.db.transaction().execute(async (trx) => {
      const match = await trx
        .selectFrom('matches')
        .selectAll()
        .where('id', '=', matchId)
        .forUpdate()
        .executeTakeFirst();
      if (!match) return null;
      if (match.state === 'COMPLETED') {
        const existing = await trx
          .selectFrom('battle_results')
          .select('id')
          .where('match_id', '=', matchId)
          .executeTakeFirst();
        return existing ? { resultId: existing.id, match } : null;
      }
      if (match.state !== 'ACTIVE' || !match.battle_started_at) return null;
      if (!match.opponent_id) return null;

      const duplicate = await trx
        .selectFrom('battle_results')
        .select('id')
        .where('match_id', '=', matchId)
        .executeTakeFirst();
      if (duplicate) return { resultId: duplicate.id, match };

      const input = await this.buildBattleInput(trx as Database, match);
      const battle = resolveBattle(input);
      const current = now();

      const profiles = await trx
        .selectFrom('player_profiles')
        .selectAll()
        .where('user_id', 'in', [match.challenger_id, match.opponent_id])
        .orderBy('user_id', 'asc')
        .forUpdate()
        .execute();
      const challengerProfile = profiles.find((row) => row.user_id === match.challenger_id);
      const opponentProfile = profiles.find((row) => row.user_id === match.opponent_id);
      if (!challengerProfile || !opponentProfile) {
        throw new Error(`Battle ${matchId} is missing player profiles`);
      }

      const challengerOutcome =
        battle.outcome === 'challenger_win'
          ? ('victory' as const)
          : battle.outcome === 'opponent_win'
            ? ('defeat' as const)
            : ('draw' as const);
      const opponentOutcome =
        battle.outcome === 'opponent_win'
          ? ('victory' as const)
          : battle.outcome === 'challenger_win'
            ? ('defeat' as const)
            : ('draw' as const);

      const challengerProgress = applyProgression(
        this.progressionState(challengerProfile),
        challengerOutcome,
      );
      const opponentProgress = applyProgression(
        this.progressionState(opponentProfile),
        opponentOutcome,
      );
      const ratings = applyRatingResult(
        challengerProfile.rating,
        opponentProfile.rating,
        battle.outcome,
      );

      const inserted = await trx
        .insertInto('battle_results')
        .values({
          match_id: matchId,
          challenger_id: match.challenger_id,
          opponent_id: match.opponent_id,
          ruleset_version: battle.rulesetVersion,
          outcome: battle.outcome,
          winner_user_id: battle.winnerUserId,
          loser_user_id: battle.loserUserId,
          challenger_points: battle.challengerPoints,
          opponent_points: battle.opponentPoints,
          challenger_score: battle.challengerScore,
          opponent_score: battle.opponentScore,
          challenger_xp: challengerProgress.xpAwarded,
          opponent_xp: opponentProgress.xpAwarded,
          challenger_rating_before: ratings.challengerBefore,
          challenger_rating_change: ratings.challengerChange,
          challenger_rating_after: ratings.challengerAfter,
          opponent_rating_before: ratings.opponentBefore,
          opponent_rating_change: ratings.opponentChange,
          opponent_rating_after: ratings.opponentAfter,
          ui_rendered_at: null,
        })
        .executeTakeFirst();
      const resultId = Number(inserted.insertId);
      if (!resultId) throw new Error('Failed to persist battle result');

      await trx
        .insertInto('battle_rounds')
        .values(
          battle.rounds.map((round) => ({
            battle_result_id: resultId,
            round_number: round.round,
            profile: round.profile,
            challenger_card_id: round.challengerCard.cardId,
            opponent_card_id: round.opponentCard.cardId,
            challenger_name: round.challengerCard.name,
            opponent_name: round.opponentCard.name,
            challenger_image_file_id: round.challengerCard.imageFileId,
            opponent_image_file_id: round.opponentCard.imageFileId,
            challenger_power: round.challengerCard.power,
            challenger_stamina: round.challengerCard.stamina,
            challenger_agility: round.challengerCard.agility,
            opponent_power: round.opponentCard.power,
            opponent_stamina: round.opponentCard.stamina,
            opponent_agility: round.opponentCard.agility,
            challenger_score: round.challengerScore,
            opponent_score: round.opponentScore,
            winner_user_id: round.winnerUserId,
            challenger_points: round.challengerPoints,
            opponent_points: round.opponentPoints,
            narrative: round.narrative,
          })),
        )
        .execute();

      await trx
        .updateTable('player_profiles')
        .set({
          xp: challengerProgress.next.xp,
          level: challengerProgress.next.level,
          matches_played: challengerProgress.next.matchesPlayed,
          wins: challengerProgress.next.wins,
          losses: challengerProgress.next.losses,
          draws: challengerProgress.next.draws,
          current_streak: challengerProgress.next.currentStreak,
          best_streak: challengerProgress.next.bestStreak,
          rating: ratings.challengerAfter,
          updated_at: current,
        })
        .where('user_id', '=', match.challenger_id)
        .execute();
      await trx
        .updateTable('player_profiles')
        .set({
          xp: opponentProgress.next.xp,
          level: opponentProgress.next.level,
          matches_played: opponentProgress.next.matchesPlayed,
          wins: opponentProgress.next.wins,
          losses: opponentProgress.next.losses,
          draws: opponentProgress.next.draws,
          current_streak: opponentProgress.next.currentStreak,
          best_streak: opponentProgress.next.bestStreak,
          rating: ratings.opponentAfter,
          updated_at: current,
        })
        .where('user_id', '=', match.opponent_id)
        .execute();

      await trx
        .insertInto('xp_transactions')
        .values([
          {
            user_id: match.challenger_id,
            amount: challengerProgress.xpAwarded,
            reason: `battle_${challengerOutcome}`,
            match_id: matchId,
            balance_after: challengerProgress.next.xp,
          },
          {
            user_id: match.opponent_id,
            amount: opponentProgress.xpAwarded,
            reason: `battle_${opponentOutcome}`,
            match_id: matchId,
            balance_after: opponentProgress.next.xp,
          },
        ])
        .execute();

      await trx
        .insertInto('player_rating_history')
        .values([
          {
            match_id: matchId,
            user_id: match.challenger_id,
            previous_rating: ratings.challengerBefore,
            rating_change: ratings.challengerChange,
            new_rating: ratings.challengerAfter,
            ruleset_version: BATTLE_RULESET_VERSION,
          },
          {
            match_id: matchId,
            user_id: match.opponent_id,
            previous_rating: ratings.opponentBefore,
            rating_change: ratings.opponentChange,
            new_rating: ratings.opponentAfter,
            ruleset_version: BATTLE_RULESET_VERSION,
          },
        ])
        .execute();

      await trx.deleteFrom('player_reservations').where('match_id', '=', matchId).execute();

      assertTransition('ACTIVE', 'COMPLETED');
      await trx
        .updateTable('matches')
        .set({
          state: 'COMPLETED',
          completed_at: current,
          version: match.version + 1,
          updated_at: current,
        })
        .where('id', '=', matchId)
        .where('state', '=', 'ACTIVE')
        .execute();
      await trx
        .insertInto('match_state_events')
        .values({
          match_id: matchId,
          from_state: 'ACTIVE',
          to_state: 'COMPLETED',
          actor_id: null,
          reason: 'battle_finalized',
        })
        .execute();

      return {
        resultId,
        match: {
          ...match,
          state: 'COMPLETED',
          completed_at: current,
        },
      };
    });

    if (finalized) {
      await this.renderResult(finalized.resultId).catch((error: unknown) => {
        this.logger.error(
          { err: error, matchId, resultId: finalized.resultId },
          'failed to render battle result',
        );
      });
    }
    return finalized;
  }

  async tick(): Promise<void> {
    const due = await this.db
      .selectFrom('matches')
      .select('id')
      .where('state', '=', 'ACTIVE')
      .where(
        'battle_started_at',
        '<=',
        new Date(Date.now() - this.config.BATTLE_INTRO_SECONDS * 1000),
      )
      .limit(10)
      .execute();
    for (const row of due) {
      try {
        await this.finalizeMatch(row.id);
      } catch (error) {
        this.logger.error({ err: error, matchId: row.id }, 'battle finalization failed');
      }
    }

    const pendingResults = await this.db
      .selectFrom('battle_results as br')
      .innerJoin('matches as m', 'm.id', 'br.match_id')
      .select('br.id')
      .where('m.state', '=', 'COMPLETED')
      .where('br.ui_rendered_at', 'is', null)
      .limit(10)
      .execute();
    for (const row of pendingResults) {
      try {
        await this.renderResult(row.id);
      } catch (error) {
        this.logger.error({ err: error, resultId: row.id }, 'battle result render failed');
      }
    }
  }

  async reconcileOnStartup(): Promise<void> {
    try {
      await this.tick();
    } catch (error) {
      this.logger.error({ err: error }, 'startup battle reconciliation failed');
    }
  }

  async loadLineup(matchId: number): Promise<BattleLineup | null> {
    const match = await this.db
      .selectFrom('matches')
      .selectAll()
      .where('id', '=', matchId)
      .executeTakeFirst();
    if (!match || !match.opponent_id) return null;
    return this.buildLineup(this.db, match);
  }

  async loadReport(resultId: number): Promise<BattleReport | null> {
    const result = await this.db
      .selectFrom('battle_results')
      .selectAll()
      .where('id', '=', resultId)
      .executeTakeFirst();
    if (!result) return null;
    const [roundRows, challenger, opponent] = await Promise.all([
      this.db
        .selectFrom('battle_rounds')
        .selectAll()
        .where('battle_result_id', '=', resultId)
        .orderBy('round_number', 'asc')
        .execute(),
      this.db
        .selectFrom('users')
        .selectAll()
        .where('telegram_id', '=', result.challenger_id)
        .executeTakeFirst(),
      this.db
        .selectFrom('users')
        .selectAll()
        .where('telegram_id', '=', result.opponent_id)
        .executeTakeFirst(),
    ]);
    if (!challenger || !opponent) return null;

    const rounds: BattleReportRound[] = roundRows.map((row) => ({
      round: row.round_number,
      profile: row.profile as CombatProfile,
      profileLabel: profileLabel(row.profile),
      profileIcon: profileIcon(row.profile),
      challengerCard: roundCard(row, 'challenger'),
      opponentCard: roundCard(row, 'opponent'),
      challengerScore: row.challenger_score,
      opponentScore: row.opponent_score,
      winnerUserId: row.winner_user_id,
      challengerPoints: row.challenger_points,
      opponentPoints: row.opponent_points,
      narrative: row.narrative,
    }));

    const player = (user: UserRow, side: 'challenger' | 'opponent'): BattleReportPlayer => ({
      id: user.telegram_id,
      name: playerName(user),
      points: side === 'challenger' ? result.challenger_points : result.opponent_points,
      score: side === 'challenger' ? result.challenger_score : result.opponent_score,
      xpAwarded: side === 'challenger' ? result.challenger_xp : result.opponent_xp,
      ratingBefore:
        side === 'challenger' ? result.challenger_rating_before : result.opponent_rating_before,
      ratingChange:
        side === 'challenger' ? result.challenger_rating_change : result.opponent_rating_change,
      ratingAfter:
        side === 'challenger' ? result.challenger_rating_after : result.opponent_rating_after,
      cards: rounds.map((round) =>
        side === 'challenger' ? round.challengerCard : round.opponentCard,
      ),
    });

    return {
      resultId: result.id,
      matchId: result.match_id,
      rulesetVersion: result.ruleset_version,
      outcome: result.outcome as BattleReport['outcome'],
      winnerUserId: result.winner_user_id,
      loserUserId: result.loser_user_id,
      challenger: player(challenger, 'challenger'),
      opponent: player(opponent, 'opponent'),
      rounds,
      finalizedAt: result.finalized_at,
    };
  }

  private async renderIntro(matchId: number): Promise<void> {
    const lineup = await this.loadLineup(matchId);
    if (!lineup) return;
    const match = await this.requireMatch(matchId);
    if (match.state !== 'ACTIVE') return;
    const image = lineup.challenger.cards[0]?.imageFileId ?? lineup.opponent.cards[0]?.imageFileId;
    if (!image) return;
    await this.renderPanel(match, renderBattleIntro(lineup), image, 'ACTIVE');
  }

  private async renderResult(resultId: number): Promise<void> {
    const report = await this.loadReport(resultId);
    if (!report) return;
    const match = await this.requireMatch(report.matchId);
    if (match.state !== 'COMPLETED') return;
    const image = report.challenger.cards[0]?.imageFileId ?? report.opponent.cards[0]?.imageFileId;
    if (!image) return;
    const rendered = await this.renderPanel(match, renderBattleResult(report), image, 'COMPLETED');
    if (rendered) {
      await this.db
        .updateTable('battle_results')
        .set({ ui_rendered_at: now() })
        .where('id', '=', resultId)
        .execute();
    }
  }

  private async renderPanel(
    match: MatchRow,
    caption: string,
    imageFileId: string,
    expectedState: 'ACTIVE' | 'COMPLETED',
  ): Promise<boolean> {
    const current = now();
    const leaseUntil = addSeconds(current, PANEL_LOCK_SECONDS);
    const acquired = await this.db
      .updateTable('matches')
      .set({ draft_lock_until: leaseUntil })
      .where('id', '=', match.id)
      .where((eb) =>
        eb.or([eb('draft_lock_until', 'is', null), eb('draft_lock_until', '<', current)]),
      )
      .executeTakeFirst();
    if (Number(acquired.numUpdatedRows) !== 1) return false;

    try {
      const fresh = await this.requireMatch(match.id);
      if (fresh.state !== expectedState) return false;
      const content: DraftPanelContent = {
        chatId: fresh.chat_id,
        threadId: fresh.message_thread_id,
        imageFileId,
        caption,
        keyboard: undefined,
      };

      if (fresh.message_id && fresh.panel_kind === 'DRAFT') {
        try {
          await this.notifier.editDraftPanelCaption({
            ...content,
            messageId: fresh.message_id,
          });
          await this.db
            .updateTable('matches')
            .set({ draft_last_ui_at: now() })
            .where('id', '=', fresh.id)
            .execute();
          return true;
        } catch (error) {
          const description = telegramErrorDescription(error);
          if (!MISSING_MESSAGE.test(description)) throw error;
          this.logger.warn({ matchId: fresh.id, description }, 'battle panel missing; recreating');
          await this.db
            .updateTable('matches')
            .set({ message_id: null, panel_kind: 'NONE', panel_position: null })
            .where('id', '=', fresh.id)
            .execute();
        }
      }

      const sent = await this.notifier.sendDraftPanel(content);
      const updated = await this.db
        .updateTable('matches')
        .set({
          message_id: sent.message_id,
          panel_kind: 'DRAFT',
          panel_position: null,
          draft_last_ui_at: now(),
          updated_at: now(),
        })
        .where('id', '=', fresh.id)
        .executeTakeFirst();
      if (Number(updated.numUpdatedRows) !== 1) {
        await this.notifier.deleteMessage(fresh.chat_id, sent.message_id).catch(() => undefined);
        return false;
      }
      if (fresh.message_id && fresh.message_id !== sent.message_id) {
        await this.notifier.deleteMessage(fresh.chat_id, fresh.message_id).catch(() => undefined);
      }
      return true;
    } finally {
      await this.db
        .updateTable('matches')
        .set({ draft_lock_until: null })
        .where('id', '=', match.id)
        .execute()
        .catch(() => undefined);
    }
  }

  private async buildLineup(executor: Database, match: MatchRow): Promise<BattleLineup> {
    if (!match.opponent_id) throw new Error('Battle lineup has no opponent');
    const [challenger, opponent, awards, deck] = await Promise.all([
      executor
        .selectFrom('users')
        .selectAll()
        .where('telegram_id', '=', match.challenger_id)
        .executeTakeFirst(),
      executor
        .selectFrom('users')
        .selectAll()
        .where('telegram_id', '=', match.opponent_id)
        .executeTakeFirst(),
      executor
        .selectFrom('match_cards')
        .selectAll()
        .where('match_id', '=', match.id)
        .where('owner_user_id', 'is not', null)
        .execute(),
      executor.selectFrom('match_deck').selectAll().where('match_id', '=', match.id).execute(),
    ]);
    if (!challenger || !opponent) throw new Error('Battle lineup is missing players');
    if (deck.length !== 10) throw new Error('Battle lineup must contain ten deck snapshots');

    const deckByPosition = new Map(deck.map((row) => [row.position, row]));
    const cardsFor = (userId: number) => {
      const mine = awards.filter((row) => row.owner_user_id === userId);
      if (mine.length !== 5) throw new Error(`Player ${userId} does not own five cards`);
      return mine
        .map((award) => {
          if (award.team_slot === null || award.card_position === null) {
            throw new Error(`Player ${userId} has an invalid team slot`);
          }
          const snapshot = deckByPosition.get(award.card_position);
          if (!snapshot || snapshot.status !== 'AWARDED' || snapshot.awarded_to !== userId) {
            throw new Error(`Player ${userId} has an invalid card snapshot`);
          }
          return {
            cardId: snapshot.card_id,
            name: snapshot.name,
            power: snapshot.power,
            stamina: snapshot.stamina,
            agility: snapshot.agility,
            imageFileId: snapshot.image_file_id,
            slot: award.team_slot,
          };
        })
        .sort((left, right) => left.slot - right.slot);
    };

    return {
      matchId: match.id,
      challenger: {
        id: challenger.telegram_id,
        name: playerName(challenger),
        cards: cardsFor(challenger.telegram_id),
      },
      opponent: {
        id: opponent.telegram_id,
        name: playerName(opponent),
        cards: cardsFor(opponent.telegram_id),
      },
    };
  }

  private async buildBattleInput(executor: Database, match: MatchRow): Promise<BattleInput> {
    const lineup = await this.buildLineup(executor, match);
    return {
      matchId: match.id,
      challenger: { userId: lineup.challenger.id, cards: lineup.challenger.cards },
      opponent: { userId: lineup.opponent.id, cards: lineup.opponent.cards },
    };
  }

  private progressionState(profile: {
    xp: number;
    level: number;
    matches_played: number;
    wins: number;
    losses: number;
    draws: number;
    current_streak: number;
    best_streak: number;
  }): ProgressionState {
    return {
      xp: profile.xp,
      level: profile.level,
      matchesPlayed: profile.matches_played,
      wins: profile.wins,
      losses: profile.losses,
      draws: profile.draws,
      currentStreak: profile.current_streak,
      bestStreak: profile.best_streak,
    };
  }

  private async requireMatch(matchId: number): Promise<MatchRow> {
    const match = await this.db
      .selectFrom('matches')
      .selectAll()
      .where('id', '=', matchId)
      .executeTakeFirst();
    if (!match) throw new NotFoundError('Match was not found');
    return match;
  }
}

function profileLabel(profile: string): string {
  if (profile === 'power') return 'Power-focused';
  if (profile === 'stamina') return 'Stamina-focused';
  if (profile === 'agility') return 'Agility-focused';
  if (profile === 'finale') return 'Finale';
  return 'Balanced';
}

function profileIcon(profile: string): string {
  if (profile === 'power') return '⚡';
  if (profile === 'stamina') return '🛡️';
  if (profile === 'agility') return '🌀';
  if (profile === 'finale') return '🔥';
  return '⚖️';
}

function roundCard(
  row: BattleRoundRow,
  side: 'challenger' | 'opponent',
): BattleReport['challenger']['cards'][number] {
  return {
    cardId: side === 'challenger' ? row.challenger_card_id : row.opponent_card_id,
    name: side === 'challenger' ? row.challenger_name : row.opponent_name,
    power: side === 'challenger' ? row.challenger_power : row.opponent_power,
    stamina: side === 'challenger' ? row.challenger_stamina : row.opponent_stamina,
    agility: side === 'challenger' ? row.challenger_agility : row.opponent_agility,
    imageFileId: side === 'challenger' ? row.challenger_image_file_id : row.opponent_image_file_id,
    slot: row.round_number,
  };
}
