import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createTestContext,
  createUser,
  hasTestDatabase,
  seedCards,
  type TestContext,
} from '../helpers/test-context.js';
import { MatchmakingService } from '../../src/services/matchmaking-service.js';

const describeDb = hasTestDatabase() ? describe : describe.skip;
const GROUP_A = -1000000000020;
const GROUP_B = -1000000000021;

describeDb('quick matchmaking queue and pairing (MySQL integration)', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await createTestContext(process.env.TEST_DATABASE_URL as string);
  });

  beforeEach(async () => {
    await ctx.resetData();
    await seedCards(ctx);
  });

  afterAll(async () => {
    await ctx.close();
  });

  async function join(userId: number, groupId = GROUP_A, title = 'Arena') {
    const user = await createUser(ctx.deps.users, userId, `Player ${userId}`);
    return ctx.deps.matchmaking.joinQueue({
      chat: { id: groupId, title, type: 'supergroup' },
      user,
      threadId: null,
    });
  }

  it('prevents duplicate queue entries across chats', async () => {
    await join(201);
    await expect(join(201)).rejects.toMatchObject({ code: 'PLAYER_BUSY' });
    await expect(join(201, GROUP_B)).rejects.toMatchObject({ code: 'PLAYER_BUSY' });

    expect(await ctx.deps.matchmaking.countQueued()).toBe(1);
    const reservations = await ctx.db
      .selectFrom('player_reservations')
      .selectAll()
      .where('user_id', '=', 201)
      .execute();
    expect(reservations).toHaveLength(1);
    expect(reservations[0]?.kind).toBe('queue');
  });

  it('handles concurrent duplicate queue joins safely', async () => {
    const results = await Promise.allSettled([join(202), join(202)]);
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter((result) => result.status === 'rejected')).toHaveLength(1);
    expect(await ctx.deps.matchmaking.countQueued()).toBe(1);
  });

  it('pairs two players in the same group and creates one match message', async () => {
    const first = await join(203);
    const second = await join(204);
    expect(first.message_id).toBeGreaterThan(0);
    expect(second.message_id).toBeGreaterThan(0);

    const paired = await ctx.deps.matchmaking.processAllQueues();
    expect(paired).toHaveLength(1);
    const match = await ctx.deps.matches.requireMatch(paired[0]?.matchId ?? 0);
    expect(match.state).toBe('CARD_DRAFT');
    expect(match.mode).toBe('quick');
    expect(match.message_id).toBeGreaterThan(0);
    expect([203, 204]).toContain(match.challenger_id);
    expect([203, 204]).toContain(match.opponent_id);

    expect(await ctx.deps.matchmaking.countQueued()).toBe(0);
    const reservations = await ctx.db
      .selectFrom('player_reservations')
      .selectAll()
      .orderBy('user_id', 'asc')
      .execute();
    expect(reservations.map((row) => row.kind)).toEqual(['match', 'match']);
    expect(reservations.every((row) => row.match_id === match.id)).toBe(true);

    expect(ctx.notifier.calls.filter((call) => call.kind === 'sendDraftPanel')).toHaveLength(1);
    expect(ctx.notifier.calls.filter((call) => call.kind === 'updateQueueMatched')).toHaveLength(2);
  });

  it('respects group boundaries and never pairs across groups', async () => {
    await join(205, GROUP_A);
    await join(206, GROUP_B);
    expect(await ctx.deps.matchmaking.processAllQueues()).toHaveLength(0);
    expect(await ctx.deps.matchmaking.countQueued()).toBe(2);
    expect(await ctx.db.selectFrom('matches').select('id').execute()).toHaveLength(0);
  });

  it('leaves the queue and releases the reservation', async () => {
    await join(207);
    const left = await ctx.deps.matchmaking.leaveQueue(207, GROUP_A);
    expect(left.user_id).toBe(207);
    expect(await ctx.deps.matchmaking.countQueued()).toBe(0);
    expect(
      await ctx.db
        .selectFrom('player_reservations')
        .select('user_id')
        .where('user_id', '=', 207)
        .executeTakeFirst(),
    ).toBeUndefined();
    expect(ctx.notifier.calls.filter((call) => call.kind === 'updateQueueLeft')).toHaveLength(1);
  });

  it('recovers persisted queues after a restart with a fresh service instance', async () => {
    await join(208);
    await join(209);
    const restarted = new MatchmakingService(
      ctx.db,
      ctx.deps.users,
      ctx.deps.matches,
      ctx.deps.draft,
      ctx.notifier,
      ctx.deps.logger,
    );
    const paired = await restarted.processAllQueues();
    expect(paired).toHaveLength(1);
    expect(await ctx.deps.matchmaking.countQueued()).toBe(0);
  });

  it('recovers a quick match whose draft panel failed to send', async () => {
    await join(210);
    await join(211);
    ctx.notifier.failNextDraftPanel = true;
    const paired = await ctx.deps.matchmaking.processAllQueues();
    expect(paired).toHaveLength(1);
    const matchId = paired[0]?.matchId ?? 0;
    const before = await ctx.deps.matches.requireMatch(matchId);
    expect(before.state).toBe('CARD_DRAFT');
    expect(before.message_id).toBeNull();

    await ctx.deps.draft.tick();
    const after = await ctx.deps.matches.requireMatch(matchId);
    expect(after.message_id).toBeGreaterThan(0);
    expect(after.panel_kind).toBe('DRAFT');
  });
});
