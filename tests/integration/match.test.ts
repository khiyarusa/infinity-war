import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createTestContext,
  createUser,
  hasTestDatabase,
  seedCards,
  type TestContext,
} from '../helpers/test-context.js';
import type { MatchRow, UserRow } from '../../src/database/types.js';
import { addSeconds } from '../../src/shared/time.js';

const describeDb = hasTestDatabase() ? describe : describe.skip;
const GROUP = -1000000000010;

describeDb('duel lobbies, acceptance, and match concurrency (MySQL integration)', () => {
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

  async function players(): Promise<{ a: UserRow; b: UserRow; c: UserRow }> {
    const a = await createUser(ctx.deps.users, 101, 'Challenger');
    const b = await createUser(ctx.deps.users, 102, 'Acceptor');
    const c = await createUser(ctx.deps.users, 103, 'Third');
    return { a, b, c };
  }

  async function challenge(challenger: UserRow): Promise<MatchRow> {
    return ctx.deps.matches.createChallenge({
      chat: { id: GROUP, title: 'Test Arena', type: 'supergroup' },
      challenger,
      threadId: null,
    });
  }

  it('creates one lobby message and reserves only the challenger', async () => {
    const { a } = await players();
    const match = await challenge(a);
    expect(match.state).toBe('WAITING_FOR_OPPONENT');
    expect(match.message_id).toBeGreaterThan(0);
    expect(match.mode).toBe('challenge');
    expect(match.expires_at.getTime()).toBeGreaterThan(Date.now());

    const reservations = await ctx.db
      .selectFrom('player_reservations')
      .selectAll()
      .where('match_id', '=', match.id)
      .execute();
    expect(reservations).toHaveLength(1);
    expect(reservations[0]?.user_id).toBe(101);

    const participants = await ctx.db
      .selectFrom('match_participants')
      .selectAll()
      .where('match_id', '=', match.id)
      .execute();
    expect(participants).toHaveLength(1);
    expect(participants[0]?.role).toBe('challenger');

    expect(ctx.notifier.calls.filter((call) => call.kind === 'sendLobby')).toHaveLength(1);
    expect(ctx.api.messages).toHaveLength(0);
  });

  it('rejects self-challenges without changing the lobby', async () => {
    const { a } = await players();
    const match = await challenge(a);
    await expect(ctx.deps.matches.acceptMatch(match.id, a)).rejects.toMatchObject({
      code: 'SELF_CHALLENGE',
    });
    const unchanged = await ctx.deps.matches.requireMatch(match.id);
    expect(unchanged.state).toBe('WAITING_FOR_OPPONENT');
    expect(unchanged.opponent_id).toBeNull();
  });

  it('accepts atomically and reserves both players', async () => {
    const { a, b } = await players();
    const match = await challenge(a);
    const accepted = await ctx.deps.matches.acceptMatch(match.id, b);
    expect(accepted.state).toBe('MATCH_ACCEPTED');
    expect(accepted.opponent_id).toBe(102);
    expect(accepted.accepted_at).toBeInstanceOf(Date);

    const reservations = await ctx.db
      .selectFrom('player_reservations')
      .selectAll()
      .where('match_id', '=', match.id)
      .orderBy('user_id', 'asc')
      .execute();
    expect(reservations.map((row) => row.user_id)).toEqual([101, 102]);
    expect(reservations.every((row) => row.kind === 'match')).toBe(true);

    const events = await ctx.db
      .selectFrom('match_state_events')
      .selectAll()
      .where('match_id', '=', match.id)
      .orderBy('id', 'asc')
      .execute();
    expect(events.map((event) => event.to_state)).toEqual([
      'WAITING_FOR_OPPONENT',
      'MATCH_ACCEPTED',
    ]);
    expect(ctx.notifier.calls.filter((call) => call.kind === 'updateAccepted')).toHaveLength(1);
  });

  it('allows only one winner when two players accept simultaneously', async () => {
    const { a, b, c } = await players();
    const match = await challenge(a);
    const results = await Promise.allSettled([
      ctx.deps.matches.acceptMatch(match.id, b),
      ctx.deps.matches.acceptMatch(match.id, c),
    ]);
    const fulfilled = results.filter((result) => result.status === 'fulfilled');
    const rejected = results.filter((result) => result.status === 'rejected');
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);

    const stored = await ctx.deps.matches.requireMatch(match.id);
    expect([102, 103]).toContain(stored.opponent_id);
    const participants = await ctx.db
      .selectFrom('match_participants')
      .selectAll()
      .where('match_id', '=', match.id)
      .execute();
    expect(participants).toHaveLength(2);
  });

  it('prevents a player from joining two matches simultaneously', async () => {
    const { a, b, c } = await players();
    const first = await challenge(a);
    const second = await challenge(c);
    await ctx.deps.matches.acceptMatch(first.id, b);
    await expect(ctx.deps.matches.acceptMatch(second.id, b)).rejects.toMatchObject({
      code: 'PLAYER_BUSY',
    });
    await expect(challenge(a)).rejects.toMatchObject({ code: 'PLAYER_BUSY' });
    expect((await ctx.deps.matches.requireMatch(second.id)).state).toBe('WAITING_FOR_OPPONENT');
  });

  it('prevents duplicate simultaneous challenge creation by one player', async () => {
    const { a } = await players();
    const results = await Promise.allSettled([challenge(a), challenge(a)]);
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter((result) => result.status === 'rejected')).toHaveLength(1);

    const matches = await ctx.db
      .selectFrom('matches')
      .selectAll()
      .where('challenger_id', '=', 101)
      .execute();
    expect(matches).toHaveLength(1);
  });

  it('only lets the challenger cancel a waiting lobby', async () => {
    const { a, b } = await players();
    const match = await challenge(a);
    await expect(ctx.deps.matches.cancelMatch(match.id, b.telegram_id)).rejects.toMatchObject({
      code: 'NOT_CHALLENGER',
    });
    const cancelled = await ctx.deps.matches.cancelMatch(match.id, a.telegram_id);
    expect(cancelled.state).toBe('CANCELLED');
    const reservations = await ctx.db
      .selectFrom('player_reservations')
      .selectAll()
      .where('match_id', '=', match.id)
      .execute();
    expect(reservations).toHaveLength(0);
    expect(ctx.notifier.calls.filter((call) => call.kind === 'updateCancelled')).toHaveLength(1);
  });

  it('expires stale lobbies and releases their reservation', async () => {
    const { a } = await players();
    const match = await challenge(a);
    await ctx.db
      .updateTable('matches')
      .set({ expires_at: addSeconds(new Date(), -10) })
      .where('id', '=', match.id)
      .execute();

    await expect(ctx.deps.matches.acceptMatch(match.id, (await players()).b)).rejects.toMatchObject(
      { code: 'MATCH_EXPIRED' },
    );
    const expired = await ctx.deps.matches.requireMatch(match.id);
    expect(expired.state).toBe('EXPIRED');
    expect(
      await ctx.db
        .selectFrom('player_reservations')
        .select('user_id')
        .where('user_id', '=', 101)
        .executeTakeFirst(),
    ).toBeUndefined();

    const { a: d } = await players();
    const second = await challenge(d);
    await ctx.db
      .updateTable('matches')
      .set({ expires_at: addSeconds(new Date(), -10) })
      .where('id', '=', second.id)
      .execute();
    expect(await ctx.deps.matches.expireLobbies()).toBeGreaterThanOrEqual(1);
    expect((await ctx.deps.matches.requireMatch(second.id)).state).toBe('EXPIRED');
  });

  it('does not leave a reservation behind when the lobby message cannot be delivered', async () => {
    const { a } = await players();
    ctx.notifier.failNextLobby = true;
    await expect(challenge(a)).rejects.toMatchObject({ code: 'DELIVERY_FAILED' });
    const matches = await ctx.db
      .selectFrom('matches')
      .selectAll()
      .where('challenger_id', '=', 101)
      .execute();
    expect(matches).toHaveLength(1);
    expect(matches[0]?.state).toBe('CANCELLED');
    expect(
      await ctx.db
        .selectFrom('player_reservations')
        .select('user_id')
        .where('user_id', '=', 101)
        .executeTakeFirst(),
    ).toBeUndefined();
  });

  it('stores the group and thread for later phases', async () => {
    const { a } = await players();
    const match = await ctx.deps.matches.createChallenge({
      chat: { id: GROUP, title: 'Threaded Arena', type: 'supergroup' },
      challenger: a,
      threadId: 55,
    });
    expect(match.chat_id).toBe(GROUP);
    expect(match.message_thread_id).toBe(55);
  });
});
