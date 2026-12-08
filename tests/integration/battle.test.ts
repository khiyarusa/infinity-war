import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createTestContext,
  createUser,
  hasTestDatabase,
  type TestContext,
} from '../helpers/test-context.js';
import { BattleService } from '../../src/services/battle-service.js';
import { addSeconds } from '../../src/shared/time.js';

const describeDb = hasTestDatabase() ? describe : describe.skip;
const GROUP = -1000000000050;

interface ReadyBattle {
  matchId: number;
  challenger: number;
  opponent: number;
}

function statTriples(value: number): Array<[number, number, number]> {
  return Array.from({ length: 5 }, () => [value, value, value] as [number, number, number]);
}

describeDb('deterministic battle, progression, rating, and history (MySQL integration)', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await createTestContext(process.env.TEST_DATABASE_URL as string);
  });

  beforeEach(async () => {
    await ctx.resetData();
  });

  afterAll(async () => {
    await ctx.close();
  });

  async function setupReadyBattle(
    challengerStats: Array<[number, number, number]>,
    opponentStats: Array<[number, number, number]>,
    challengerId = 601,
    opponentId = 602,
  ): Promise<ReadyBattle> {
    const challenger = await createUser(ctx.deps.users, challengerId, 'Challenger');
    const opponent = await createUser(ctx.deps.users, opponentId, 'Opponent');
    await ctx.db
      .insertInto('telegram_chats')
      .values({ chat_id: GROUP, title: 'Battle Arena', type: 'supergroup' })
      .onDuplicateKeyUpdate({ title: 'Battle Arena', type: 'supergroup', updated_at: new Date() })
      .execute();

    const makeCard = async (name: string, stats: [number, number, number]) =>
      ctx.db.transaction().execute((trx) =>
        ctx.deps.cards.createCard(trx, {
          name,
          power: stats[0],
          stamina: stats[1],
          agility: stats[2],
          imageFileId: `battle-image-${name}`,
          imageFileUniqueId: `battle-unique-${name}`,
          archivedChatId: -1000000000002,
          archivedMessageId: 50_000,
          uploadedBy: null,
        }),
      );

    const challengerCards = [];
    const opponentCards = [];
    for (let index = 0; index < 5; index += 1) {
      challengerCards.push(
        await makeCard(`Challenger ${index + 1}`, challengerStats[index] ?? [50, 50, 50]),
      );
      opponentCards.push(
        await makeCard(`Opponent ${index + 1}`, opponentStats[index] ?? [50, 50, 50]),
      );
    }

    const inserted = await ctx.db
      .insertInto('matches')
      .values({
        chat_id: GROUP,
        mode: 'challenge',
        state: 'READY_FOR_BATTLE',
        challenger_id: challenger.telegram_id,
        opponent_id: opponent.telegram_id,
        message_id: 9000,
        message_thread_id: null,
        panel_kind: 'DRAFT',
        panel_position: 9,
        draft_position: 10,
        fallback_user_id: challenger.telegram_id,
        draft_started_at: new Date(),
        draft_completed_at: new Date(),
        battle_started_at: null,
        draft_lock_until: null,
        draft_last_ui_at: new Date(),
        created_by: challenger.telegram_id,
        version: 2,
        accepted_at: new Date(),
        expires_at: addSeconds(new Date(), 86_400),
        completed_at: null,
      })
      .executeTakeFirst();
    const matchId = Number(inserted.insertId);
    if (!matchId) throw new Error('failed to create ready match');

    await ctx.db
      .insertInto('match_participants')
      .values([
        { match_id: matchId, user_id: challenger.telegram_id, role: 'challenger' },
        { match_id: matchId, user_id: opponent.telegram_id, role: 'opponent' },
      ])
      .execute();
    await ctx.db
      .insertInto('match_budgets')
      .values([
        {
          match_id: matchId,
          user_id: challenger.telegram_id,
          initial_shards: 50,
          remaining_shards: 50,
          reserved_shards: 0,
        },
        {
          match_id: matchId,
          user_id: opponent.telegram_id,
          initial_shards: 50,
          remaining_shards: 50,
          reserved_shards: 0,
        },
      ])
      .execute();
    await ctx.db
      .insertInto('player_reservations')
      .values([
        { user_id: challenger.telegram_id, kind: 'match', match_id: matchId, queue_id: null },
        { user_id: opponent.telegram_id, kind: 'match', match_id: matchId, queue_id: null },
      ])
      .execute();

    const deckRows = [];
    const cardRows = [];
    const transactionRows = [];
    for (let index = 0; index < 5; index += 1) {
      const a = challengerCards[index]!;
      const b = opponentCards[index]!;
      deckRows.push(
        {
          match_id: matchId,
          card_id: a.id,
          position: index,
          name: a.name,
          power: a.power,
          stamina: a.stamina,
          agility: a.agility,
          image_file_id: a.image_file_id,
          image_file_unique_id: a.image_file_unique_id,
          status: 'AWARDED',
          claim_window_ends_at: null,
          presented_at: new Date(),
          awarded_to: challenger.telegram_id,
          award_type: 'claim',
          price: 0,
          awarded_at: new Date(),
        },
        {
          match_id: matchId,
          card_id: b.id,
          position: index + 5,
          name: b.name,
          power: b.power,
          stamina: b.stamina,
          agility: b.agility,
          image_file_id: b.image_file_id,
          image_file_unique_id: b.image_file_unique_id,
          status: 'AWARDED',
          claim_window_ends_at: null,
          presented_at: new Date(),
          awarded_to: opponent.telegram_id,
          award_type: 'claim',
          price: 0,
          awarded_at: new Date(),
        },
      );
      cardRows.push(
        {
          match_id: matchId,
          card_id: a.id,
          card_position: index,
          owner_user_id: challenger.telegram_id,
          team_slot: index + 1,
          acquisition_type: 'claim',
          acquisition_price: 0,
          auction_id: null,
          acquired_at: new Date(),
        },
        {
          match_id: matchId,
          card_id: b.id,
          card_position: index + 5,
          owner_user_id: opponent.telegram_id,
          team_slot: index + 1,
          acquisition_type: 'claim',
          acquisition_price: 0,
          auction_id: null,
          acquired_at: new Date(),
        },
      );
      transactionRows.push(
        {
          match_id: matchId,
          card_id: a.id,
          card_position: index,
          user_id: challenger.telegram_id,
          acquisition_type: 'claim',
          price: 0,
          auction_id: null,
          balance_after: 50,
        },
        {
          match_id: matchId,
          card_id: b.id,
          card_position: index + 5,
          user_id: opponent.telegram_id,
          acquisition_type: 'claim',
          price: 0,
          auction_id: null,
          balance_after: 50,
        },
      );
    }
    await ctx.db.insertInto('match_deck').values(deckRows).execute();
    await ctx.db.insertInto('match_cards').values(cardRows).execute();
    await ctx.db.insertInto('match_card_transactions').values(transactionRows).execute();

    return {
      matchId,
      challenger: challenger.telegram_id,
      opponent: opponent.telegram_id,
    };
  }

  async function battleResult(matchId: number) {
    return ctx.db
      .selectFrom('battle_results')
      .selectAll()
      .where('match_id', '=', matchId)
      .executeTakeFirstOrThrow();
  }

  async function profile(userId: number) {
    return ctx.db
      .selectFrom('player_profiles')
      .selectAll()
      .where('user_id', '=', userId)
      .executeTakeFirstOrThrow();
  }

  it('resolves a challenger victory once and persists the full audit trail', async () => {
    const setup = await setupReadyBattle(statTriples(80), statTriples(20));
    await ctx.deps.battle.startBattle(setup.matchId, setup.challenger);
    const finalized = await ctx.deps.battle.finalizeMatch(setup.matchId);
    expect(finalized).not.toBeNull();

    const match = await ctx.deps.matches.requireMatch(setup.matchId);
    expect(match.state).toBe('COMPLETED');
    const result = await battleResult(setup.matchId);
    expect(result).toMatchObject({
      match_id: setup.matchId,
      challenger_id: setup.challenger,
      opponent_id: setup.opponent,
      outcome: 'challenger_win',
      winner_user_id: setup.challenger,
      loser_user_id: setup.opponent,
      challenger_points: 15,
      opponent_points: 0,
      challenger_xp: 100,
      opponent_xp: 40,
      challenger_rating_before: 1000,
      challenger_rating_after: 1016,
      opponent_rating_after: 984,
    });
    expect(result.ui_rendered_at).toBeInstanceOf(Date);

    const rounds = await ctx.db
      .selectFrom('battle_rounds')
      .selectAll()
      .where('battle_result_id', '=', result.id)
      .orderBy('round_number', 'asc')
      .execute();
    expect(rounds).toHaveLength(5);
    expect(rounds.map((round) => round.profile)).toEqual([
      'balanced',
      'power',
      'stamina',
      'agility',
      'finale',
    ]);
    expect(rounds.every((round) => round.winner_user_id === setup.challenger)).toBe(true);

    const challengerProfile = await profile(setup.challenger);
    expect(challengerProfile).toMatchObject({
      xp: 100,
      level: 2,
      matches_played: 1,
      wins: 1,
      losses: 0,
      draws: 0,
      current_streak: 1,
      best_streak: 1,
      rating: 1016,
    });
    const opponentProfile = await profile(setup.opponent);
    expect(opponentProfile).toMatchObject({
      xp: 40,
      level: 1,
      matches_played: 1,
      wins: 0,
      losses: 1,
      draws: 0,
      current_streak: 0,
      rating: 984,
    });

    expect(
      await ctx.db
        .selectFrom('xp_transactions')
        .select('id')
        .where('match_id', '=', setup.matchId)
        .execute(),
    ).toHaveLength(2);
    expect(
      await ctx.db
        .selectFrom('player_rating_history')
        .select('id')
        .where('match_id', '=', setup.matchId)
        .execute(),
    ).toHaveLength(2);
    expect(
      await ctx.db
        .selectFrom('player_reservations')
        .select('user_id')
        .where('match_id', '=', setup.matchId)
        .execute(),
    ).toHaveLength(0);

    const history = await ctx.deps.history.listPlayerHistory(setup.challenger);
    expect(history.entries[0]).toMatchObject({
      resultId: result.id,
      rawOutcome: 'challenger_win',
      challengerPoints: 15,
      opponentPoints: 0,
      challengerRatingChange: 16,
      challengerXp: 100,
    });
    const detail = await ctx.deps.history.getPlayerHistoryDetail(result.id, setup.challenger);
    expect(detail.rounds).toHaveLength(5);
    expect(detail.challenger.cards).toHaveLength(5);
    expect(detail.challenger.cards[0]?.name).toBe('Challenger 1');
    await expect(ctx.deps.history.getPlayerHistoryDetail(result.id, 999_999)).rejects.toMatchObject(
      { code: 'NOT_PARTICIPANT' },
    );

    const leaderboard = await ctx.deps.ranking.getLeaderboard(0, 10);
    expect(leaderboard.entries[0]?.userId).toBe(setup.challenger);
    expect(leaderboard.entries[0]?.rating).toBe(1016);
    const firstPage = await ctx.deps.ranking.getLeaderboard(0, 1);
    expect(firstPage.entries).toHaveLength(1);
    expect(firstPage.entries[0]?.userId).toBe(setup.challenger);
    expect(firstPage.total).toBe(2);
    const adminHistory = await ctx.deps.history.listAdminHistory(0, 10);
    expect(adminHistory.entries[0]?.resultId).toBe(result.id);
    expect(adminHistory.entries[0]?.challengerName).toBe('Challenger');
  });

  it('handles opponent victories and official draws', async () => {
    const opponentWin = await setupReadyBattle(statTriples(20), statTriples(90));
    await ctx.deps.battle.startBattle(opponentWin.matchId, opponentWin.challenger);
    await ctx.deps.battle.finalizeMatch(opponentWin.matchId);
    const opponentResult = await battleResult(opponentWin.matchId);
    expect(opponentResult.outcome).toBe('opponent_win');
    expect(opponentResult.opponent_rating_after).toBe(1016);
    expect(await profile(opponentWin.opponent)).toMatchObject({ wins: 1, rating: 1016 });
    expect(await profile(opponentWin.challenger)).toMatchObject({ losses: 1, rating: 984 });

    await ctx.resetData();
    const draw = await setupReadyBattle(statTriples(50), statTriples(50), 701, 702);
    await ctx.deps.battle.startBattle(draw.matchId, draw.challenger);
    await ctx.deps.battle.finalizeMatch(draw.matchId);
    const drawResult = await battleResult(draw.matchId);
    expect(drawResult).toMatchObject({
      outcome: 'draw',
      winner_user_id: null,
      loser_user_id: null,
      challenger_points: 5,
      opponent_points: 5,
      challenger_xp: 60,
      opponent_xp: 60,
      challenger_rating_change: 0,
      opponent_rating_change: 0,
    });
    expect(await profile(draw.challenger)).toMatchObject({
      xp: 60,
      level: 1,
      draws: 1,
      wins: 0,
      rating: 1000,
    });
  });

  it('is idempotent under duplicate and concurrent finalization', async () => {
    const setup = await setupReadyBattle(statTriples(75), statTriples(25));
    await ctx.deps.battle.startBattle(setup.matchId, setup.challenger);
    const results = await Promise.all([
      ctx.deps.battle.finalizeMatch(setup.matchId),
      ctx.deps.battle.finalizeMatch(setup.matchId),
      ctx.deps.battle.startBattle(setup.matchId, setup.challenger).catch(() => null),
    ]);
    expect(results[0]).not.toBeNull();
    expect(results[1]).not.toBeNull();
    const rows = await ctx.db
      .selectFrom('battle_results')
      .select('id')
      .where('match_id', '=', setup.matchId)
      .execute();
    expect(rows).toHaveLength(1);
    expect(
      await ctx.db
        .selectFrom('xp_transactions')
        .select('id')
        .where('match_id', '=', setup.matchId)
        .execute(),
    ).toHaveLength(2);
    expect((await profile(setup.challenger)).matches_played).toBe(1);
  });

  it('rejects unauthorized starts and allows only one concurrent start', async () => {
    const setup = await setupReadyBattle(statTriples(60), statTriples(40));
    const outsider = await createUser(ctx.deps.users, 777, 'Outsider');
    await expect(
      ctx.deps.battle.startBattle(setup.matchId, outsider.telegram_id),
    ).rejects.toMatchObject({ code: 'NOT_PARTICIPANT' });
    expect((await ctx.deps.matches.requireMatch(setup.matchId)).state).toBe('READY_FOR_BATTLE');

    const starts = await Promise.allSettled([
      ctx.deps.battle.startBattle(setup.matchId, setup.challenger),
      ctx.deps.battle.startBattle(setup.matchId, setup.opponent),
    ]);
    expect(starts.filter((entry) => entry.status === 'fulfilled')).toHaveLength(1);
    expect((await ctx.deps.matches.requireMatch(setup.matchId)).state).toBe('ACTIVE');
  });

  it('recreates a missing result panel and still marks the result rendered', async () => {
    const setup = await setupReadyBattle(statTriples(70), statTriples(30));
    await ctx.deps.battle.startBattle(setup.matchId, setup.challenger);
    ctx.notifier.failNextMissingEdit = true;
    await ctx.deps.battle.finalizeMatch(setup.matchId);
    const match = await ctx.deps.matches.requireMatch(setup.matchId);
    expect(match.state).toBe('COMPLETED');
    expect(match.message_id).not.toBe(9000);
    expect((await battleResult(setup.matchId)).ui_rendered_at).toBeInstanceOf(Date);
    expect(ctx.notifier.calls.some((call) => call.kind === 'sendDraftPanel')).toBe(true);
  });

  it('validates admin card edits and exposes the matches permission', async () => {
    const card = await ctx.db.transaction().execute((trx) =>
      ctx.deps.cards.createCard(trx, {
        name: 'Admin Edit Card',
        power: 50,
        stamina: 50,
        agility: 50,
        imageFileId: 'admin-edit-file',
        imageFileUniqueId: 'admin-edit-unique',
        archivedChatId: -1000000000002,
        archivedMessageId: 60_000,
        uploadedBy: 900000001,
      }),
    );
    await expect(ctx.deps.cards.updateCard(card.id, { power: 0 })).rejects.toThrow();
    await expect(ctx.deps.cards.updateCard(card.id, { stamina: 101 })).rejects.toThrow();
    const updated = await ctx.deps.cards.updateCard(card.id, {
      name: 'Renamed Card',
      power: 99,
      stamina: 88,
      agility: 77,
    });
    expect(updated).toMatchObject({ name: 'Renamed Card', power: 99, stamina: 88, agility: 77 });
    const inactive = await ctx.deps.cards.setActive(card.id, false);
    expect(inactive.is_active).toBe(0);
    expect(await ctx.deps.permissions.hasPermission(900000002, 'matches.view')).toBe(true);
    expect(await ctx.deps.permissions.hasPermission(900000002, 'cards.manage')).toBe(true);
  });

  it('applies concurrent matches for one player without losing progression', async () => {
    const first = await setupReadyBattle(statTriples(70), statTriples(30), 601, 602);
    await ctx.db
      .deleteFrom('player_reservations')
      .where('user_id', '=', first.challenger)
      .execute();
    const second = await setupReadyBattle(statTriples(70), statTriples(30), 601, 603);
    await ctx.deps.battle.startBattle(first.matchId, 601);
    await ctx.deps.battle.startBattle(second.matchId, 601);
    await Promise.all([
      ctx.deps.battle.finalizeMatch(first.matchId),
      ctx.deps.battle.finalizeMatch(second.matchId),
    ]);
    const updated = await profile(601);
    expect(updated).toMatchObject({
      xp: 200,
      level: 2,
      matches_played: 2,
      wins: 2,
      current_streak: 2,
      best_streak: 2,
    });
    expect(updated.rating).toBeGreaterThan(1016);
    expect(
      await ctx.db
        .selectFrom('battle_results')
        .select('id')
        .where('challenger_id', '=', 601)
        .execute(),
    ).toHaveLength(2);
  });

  it('recovers an active battle and a pending result after a restart', async () => {
    const setup = await setupReadyBattle(statTriples(70), statTriples(30));
    await ctx.deps.battle.startBattle(setup.matchId, setup.challenger);
    await ctx.db
      .updateTable('matches')
      .set({ battle_started_at: addSeconds(new Date(), -30) })
      .where('id', '=', setup.matchId)
      .execute();
    const restarted = new BattleService(ctx.db, ctx.notifier, ctx.config, ctx.deps.logger);
    await restarted.tick();
    expect((await ctx.deps.matches.requireMatch(setup.matchId)).state).toBe('COMPLETED');
    expect((await battleResult(setup.matchId)).ui_rendered_at).toBeInstanceOf(Date);
  });

  it('commits settlement even when Telegram result editing fails, then retries', async () => {
    const setup = await setupReadyBattle(statTriples(70), statTriples(30));
    await ctx.deps.battle.startBattle(setup.matchId, setup.challenger);
    ctx.notifier.failNextEdit = true;
    await ctx.deps.battle.finalizeMatch(setup.matchId);
    expect((await ctx.deps.matches.requireMatch(setup.matchId)).state).toBe('COMPLETED');
    expect((await battleResult(setup.matchId)).ui_rendered_at).toBeNull();
    await ctx.deps.battle.tick();
    expect((await battleResult(setup.matchId)).ui_rendered_at).toBeInstanceOf(Date);
  });

  it('keeps historical card snapshots immutable after catalog edits and deactivation', async () => {
    const setup = await setupReadyBattle(statTriples(65), statTriples(35));
    await ctx.deps.battle.startBattle(setup.matchId, setup.challenger);
    const finalized = await ctx.deps.battle.finalizeMatch(setup.matchId);
    const resultId = finalized?.resultId ?? 0;
    const card = await ctx.db
      .selectFrom('cards')
      .selectAll()
      .where('id', '=', 1)
      .executeTakeFirstOrThrow();
    await ctx.deps.cards.updateCard(1, {
      name: 'Edited Forever',
      power: 1,
      stamina: 1,
      agility: 1,
    });
    await ctx.deps.cards.setActive(1, false);
    const detail = await ctx.deps.history.getAdminHistoryDetail(resultId);
    const allCards = [...detail.challenger.cards, ...detail.opponent.cards];
    const frozen = allCards.find((entry) => entry.cardId === 1);
    expect(frozen?.name).toBe(card.name);
    expect(frozen?.power).toBe(card.power);
    expect((await ctx.deps.cards.requireById(1)).name).toBe('Edited Forever');
  });

  it('blocks reuse of completed match actions and releases player reservations', async () => {
    const setup = await setupReadyBattle(statTriples(70), statTriples(30));
    await ctx.deps.battle.startBattle(setup.matchId, setup.challenger);
    await ctx.deps.battle.finalizeMatch(setup.matchId);
    await expect(
      ctx.deps.draft.claimCard(setup.matchId, setup.challenger, 9),
    ).rejects.toMatchObject({ code: 'DRAFT_NOT_ACTIVE' });
    expect(
      await ctx.db
        .selectFrom('player_reservations')
        .select('user_id')
        .where('user_id', '=', setup.challenger)
        .executeTakeFirst(),
    ).toBeUndefined();
    const next = await ctx.deps.matches.createChallenge({
      chat: { id: GROUP, title: 'Battle Arena', type: 'supergroup' },
      challenger: await ctx.deps.users.ensureUser({
        id: setup.challenger,
        username: null,
        first_name: 'Challenger',
        last_name: null,
        language_code: 'en',
      }),
      threadId: null,
    });
    expect(next.state).toBe('WAITING_FOR_OPPONENT');
  });
});
