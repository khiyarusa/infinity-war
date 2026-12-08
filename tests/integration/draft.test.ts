import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createTestContext,
  createUser,
  hasTestDatabase,
  seedCards,
  type TestContext,
} from '../helpers/test-context.js';
import type { MatchRow, UserRow } from '../../src/database/types.js';
import { DRAFT_TOTAL_CARDS } from '../../src/game/constants.js';
import { addSeconds } from '../../src/shared/time.js';

const describeDb = hasTestDatabase() ? describe : describe.skip;
const GROUP = -1000000000030;

describeDb('card draft, claims, fallback, and completion (MySQL integration)', () => {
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

  async function startMatch(cardCount = 12): Promise<{
    match: MatchRow;
    a: UserRow;
    b: UserRow;
  }> {
    await seedCards(ctx, cardCount);
    const a = await createUser(ctx.deps.users, 301, 'Challenger');
    const b = await createUser(ctx.deps.users, 302, 'Opponent');
    const lobby = await ctx.deps.matches.createChallenge({
      chat: { id: GROUP, title: 'Draft Arena', type: 'supergroup' },
      challenger: a,
      threadId: null,
    });
    await ctx.deps.matches.acceptMatch(lobby.id, b);
    const match = await ctx.deps.draft.startMatch(lobby.id);
    return { match, a, b };
  }

  async function currentDeck(matchId: number) {
    return ctx.db
      .selectFrom('match_deck')
      .selectAll()
      .where('match_id', '=', matchId)
      .where('status', 'in', ['PRESENTED', 'AUCTION'])
      .executeTakeFirstOrThrow();
  }

  async function expireClaimWindow(matchId: number): Promise<boolean> {
    const deck = await currentDeck(matchId);
    await ctx.db
      .updateTable('match_deck')
      .set({ claim_window_ends_at: addSeconds(new Date(), -1) })
      .where('id', '=', deck.id)
      .execute();
    return ctx.deps.draft.resolveClaimWindow(matchId);
  }

  async function awardCounts(matchId: number) {
    const rows = await ctx.db
      .selectFrom('match_cards')
      .selectAll()
      .where('match_id', '=', matchId)
      .execute();
    return {
      rows,
      a: rows.filter((row) => row.owner_user_id === 301).length,
      b: rows.filter((row) => row.owner_user_id === 302).length,
    };
  }

  it('builds a persisted 10-card deck, budgets, and one media panel', async () => {
    const { match } = await startMatch();
    expect(match.state).toBe('CARD_DRAFT');
    expect(match.draft_position).toBe(0);
    expect(match.panel_kind).toBe('DRAFT');
    expect(match.message_id).toBeGreaterThan(0);
    expect(match.fallback_user_id).toBe(301);

    const deck = await ctx.db
      .selectFrom('match_deck')
      .selectAll()
      .where('match_id', '=', match.id)
      .orderBy('position', 'asc')
      .execute();
    expect(deck).toHaveLength(DRAFT_TOTAL_CARDS);
    expect(new Set(deck.map((row) => row.card_id)).size).toBe(DRAFT_TOTAL_CARDS);
    expect(deck.map((row) => row.position)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(deck[0]?.status).toBe('PRESENTED');
    expect(deck[0]?.claim_window_ends_at?.getTime()).toBeGreaterThan(Date.now());
    expect(deck.slice(1).every((row) => row.status === 'PENDING')).toBe(true);
    expect(deck.every((row) => row.name.startsWith('Seed Card'))).toBe(true);
    expect(deck.every((row) => row.image_file_id.startsWith('seed-file-'))).toBe(true);

    const budgets = await ctx.db
      .selectFrom('match_budgets')
      .selectAll()
      .where('match_id', '=', match.id)
      .orderBy('user_id', 'asc')
      .execute();
    expect(budgets).toHaveLength(2);
    expect(budgets.every((row) => row.initial_shards === 50 && row.remaining_shards === 50)).toBe(
      true,
    );
    expect(await awardCounts(match.id)).toMatchObject({ a: 0, b: 0 });

    expect(ctx.notifier.calls.filter((call) => call.kind === 'sendDraftPanel')).toHaveLength(1);
    expect(ctx.notifier.calls.filter((call) => call.kind === 'deleteMessage')).toHaveLength(1);
    const panel = ctx.notifier.calls.find((call) => call.kind === 'sendDraftPanel');
    expect(panel?.content?.caption).toContain(deck[0]?.name ?? '');
    expect(panel?.content?.keyboard?.inline_keyboard[0]?.[0]?.text).toContain('CLAIM');
  });

  it('refuses to start a match with fewer than ten active cards', async () => {
    await seedCards(ctx, 9);
    const a = await createUser(ctx.deps.users, 303, 'A');
    const b = await createUser(ctx.deps.users, 304, 'B');
    const lobby = await ctx.deps.matches.createChallenge({
      chat: { id: GROUP, title: 'Draft Arena', type: 'supergroup' },
      challenger: a,
      threadId: null,
    });
    await expect(ctx.deps.matches.acceptMatch(lobby.id, b)).rejects.toMatchObject({
      code: 'NOT_ENOUGH_CARDS',
    });
    const stored = await ctx.deps.matches.requireMatch(lobby.id);
    expect(stored.state).toBe('WAITING_FOR_OPPONENT');
    expect(await ctx.db.selectFrom('match_budgets').select('user_id').execute()).toHaveLength(0);
  });

  it('excludes inactive cards and snapshots stats against later edits', async () => {
    await seedCards(ctx, 12);
    await ctx.db.updateTable('cards').set({ is_active: 0 }).where('id', '=', 1).execute();
    const a = await createUser(ctx.deps.users, 305, 'A');
    const b = await createUser(ctx.deps.users, 306, 'B');
    const lobby = await ctx.deps.matches.createChallenge({
      chat: { id: GROUP, title: 'Draft Arena', type: 'supergroup' },
      challenger: a,
      threadId: null,
    });
    await ctx.deps.matches.acceptMatch(lobby.id, b);
    const match = await ctx.deps.draft.startMatch(lobby.id);

    const deck = await ctx.db
      .selectFrom('match_deck')
      .selectAll()
      .where('match_id', '=', match.id)
      .execute();
    expect(deck.some((row) => row.card_id === 1)).toBe(false);

    const first = await currentDeck(match.id);
    await ctx.db
      .updateTable('cards')
      .set({ name: 'Changed', power: 1, stamina: 1, agility: 1 })
      .where('id', '=', first.card_id)
      .execute();
    const view = await ctx.deps.draft.loadView(match.id);
    expect(view?.card?.name).toBe(first.name);
    expect(view?.card?.power).toBe(first.power);
  });

  it('awards a single claimed card free after the window expires', async () => {
    const { match } = await startMatch();
    const deck = await currentDeck(match.id);
    const result = await ctx.deps.draft.claimCard(match.id, 301, deck.position);
    expect(result.kind).toBe('claimed');
    expect((await currentDeck(match.id)).status).toBe('PRESENTED');

    expect(await expireClaimWindow(match.id)).toBe(true);
    const awards = await awardCounts(match.id);
    expect(awards.a).toBe(1);
    expect(awards.b).toBe(0);
    expect(awards.rows[0]).toMatchObject({
      owner_user_id: 301,
      acquisition_type: 'claim',
      acquisition_price: 0,
      team_slot: 1,
    });
    const budget = await ctx.db
      .selectFrom('match_budgets')
      .selectAll()
      .where('match_id', '=', match.id)
      .where('user_id', '=', 301)
      .executeTakeFirstOrThrow();
    expect(budget.remaining_shards).toBe(50);

    const next = await currentDeck(match.id);
    expect(next.position).toBe(1);
    expect(next.status).toBe('PRESENTED');
    const stored = await ctx.deps.matches.requireMatch(match.id);
    expect(stored.draft_position).toBe(1);
    expect(stored.state).toBe('CARD_DRAFT');
    expect(ctx.notifier.calls.some((call) => call.kind === 'editDraftPanelMedia')).toBe(true);
  });

  it('rejects duplicate, late, stale, and unauthorized claims', async () => {
    const { match } = await startMatch();
    const deck = await currentDeck(match.id);
    expect((await ctx.deps.draft.claimCard(match.id, 301, deck.position)).kind).toBe('claimed');
    expect((await ctx.deps.draft.claimCard(match.id, 301, deck.position)).kind).toBe(
      'already_claimed',
    );

    const outsider = await createUser(ctx.deps.users, 399, 'Outsider');
    await expect(
      ctx.deps.draft.claimCard(match.id, outsider.telegram_id, deck.position),
    ).rejects.toMatchObject({ code: 'NOT_PARTICIPANT' });
    await expect(ctx.deps.draft.claimCard(match.id, 302, deck.position + 1)).rejects.toMatchObject({
      code: 'CLAIM_CLOSED',
    });

    await ctx.db
      .updateTable('match_deck')
      .set({ claim_window_ends_at: addSeconds(new Date(), -1) })
      .where('id', '=', deck.id)
      .execute();
    await expect(ctx.deps.draft.claimCard(match.id, 302, deck.position)).rejects.toMatchObject({
      code: 'CLAIM_CLOSED',
    });
  });

  it('starts one auction when both players claim', async () => {
    const { match } = await startMatch();
    const deck = await currentDeck(match.id);
    expect((await ctx.deps.draft.claimCard(match.id, 301, deck.position)).kind).toBe('claimed');
    expect((await ctx.deps.draft.claimCard(match.id, 302, deck.position)).kind).toBe(
      'auction_started',
    );

    const auction = await ctx.db
      .selectFrom('auctions')
      .selectAll()
      .where('match_id', '=', match.id)
      .executeTakeFirstOrThrow();
    expect(auction.state).toBe('OPEN');
    expect(auction.current_bid).toBe(0);
    expect(auction.current_bidder_id).toBeNull();
    expect(auction.first_claimer_id).toBe(301);
    expect(auction.card_position).toBe(deck.position);
    expect(auction.max_ends_at?.getTime()).toBeGreaterThan(auction.ends_at?.getTime() ?? 0);
    expect((await currentDeck(match.id)).status).toBe('AUCTION');
  });

  it('handles simultaneous claims without duplicate auctions', async () => {
    const { match } = await startMatch();
    const deck = await currentDeck(match.id);
    const results = await Promise.allSettled([
      ctx.deps.draft.claimCard(match.id, 301, deck.position),
      ctx.deps.draft.claimCard(match.id, 302, deck.position),
    ]);
    expect(results.every((result) => result.status === 'fulfilled')).toBe(true);
    const kinds = results
      .filter((result) => result.status === 'fulfilled')
      .map((result) => result.value.kind)
      .sort();
    expect(kinds).toEqual(['auction_started', 'claimed']);
    const auctions = await ctx.db
      .selectFrom('auctions')
      .select('id')
      .where('match_id', '=', match.id)
      .execute();
    expect(auctions).toHaveLength(1);
    expect(
      await ctx.db
        .selectFrom('match_claims')
        .select('id')
        .where('match_id', '=', match.id)
        .execute(),
    ).toHaveLength(2);
  });

  it('falls back deterministically and alternates priority on ties', async () => {
    const { match } = await startMatch();
    expect(match.fallback_user_id).toBe(301);

    expect(await expireClaimWindow(match.id)).toBe(true);
    let stored = await ctx.deps.matches.requireMatch(match.id);
    expect(stored.fallback_user_id).toBe(302);
    expect((await awardCounts(match.id)).a).toBe(1);

    expect(await expireClaimWindow(match.id)).toBe(true);
    stored = await ctx.deps.matches.requireMatch(match.id);
    expect(stored.fallback_user_id).toBe(302);
    expect((await awardCounts(match.id)).b).toBe(1);

    expect(await expireClaimWindow(match.id)).toBe(true);
    stored = await ctx.deps.matches.requireMatch(match.id);
    expect(stored.fallback_user_id).toBe(301);
    const awards = await awardCounts(match.id);
    expect(awards.b).toBe(2);
  });

  it('completes exactly five cards per player and reaches READY_FOR_BATTLE', async () => {
    const { match } = await startMatch();
    for (let index = 0; index < DRAFT_TOTAL_CARDS; index += 1) {
      const state = await ctx.deps.matches.requireMatch(match.id);
      if (state.state === 'READY_FOR_BATTLE') break;
      expect(await expireClaimWindow(match.id)).toBe(true);
    }

    const stored = await ctx.deps.matches.requireMatch(match.id);
    expect(stored.state).toBe('READY_FOR_BATTLE');
    expect(stored.draft_position).toBe(10);
    expect(stored.draft_completed_at).toBeInstanceOf(Date);
    const awards = await awardCounts(match.id);
    expect(awards.a).toBe(5);
    expect(awards.b).toBe(5);
    expect(awards.rows).toHaveLength(10);
    const automatic = awards.rows.find((row) => row.card_position === 9);
    expect(automatic?.acquisition_type).toBe('auto');
    expect(new Set(awards.rows.map((row) => row.card_id)).size).toBe(10);
    expect(new Set(awards.rows.map((row) => row.card_position)).size).toBe(10);
    expect(new Set(awards.rows.map((row) => `${row.owner_user_id}:${row.team_slot}`)).size).toBe(
      10,
    );

    const budgets = await ctx.db
      .selectFrom('match_budgets')
      .selectAll()
      .where('match_id', '=', match.id)
      .execute();
    expect(budgets.every((row) => row.remaining_shards === 50)).toBe(true);

    const view = await ctx.deps.draft.loadView(match.id);
    expect(view?.state).toBe('READY_FOR_BATTLE');
    expect(view?.teams[0]?.cards).toHaveLength(5);
    expect(view?.teams[1]?.cards).toHaveLength(5);

    const lastPanel = [...ctx.notifier.calls]
      .reverse()
      .find((call) => call.kind === 'editDraftPanelCaption');
    expect(lastPanel?.content?.caption).toContain('DRAFT COMPLETE');
    expect(lastPanel?.content?.caption).toContain('THE BATTLE IS NEXT');
    expect(lastPanel?.content?.keyboard?.inline_keyboard[0]?.[0]?.text).toContain('BEGIN BATTLE');
    expect(ctx.notifier.calls.filter((call) => call.kind === 'sendDraftPanel')).toHaveLength(1);
  });

  it('recreates the panel when Telegram reports the message as missing', async () => {
    const { match } = await startMatch();
    const before = ctx.notifier.calls.filter((call) => call.kind === 'sendDraftPanel').length;
    ctx.notifier.failNextMissingEdit = true;
    await ctx.deps.draft.renderMatch(match.id);
    const after = ctx.notifier.calls.filter((call) => call.kind === 'sendDraftPanel').length;
    expect(after).toBe(before + 1);
    const stored = await ctx.deps.matches.requireMatch(match.id);
    expect(stored.message_id).toBeGreaterThan(0);
    expect(stored.panel_kind).toBe('DRAFT');
  });

  it('recreates a missing panel and resumes due deadlines after a restart', async () => {
    const { match } = await startMatch();
    await ctx.db
      .updateTable('matches')
      .set({ message_id: null, panel_kind: 'NONE', panel_position: null })
      .where('id', '=', match.id)
      .execute();

    await ctx.deps.draft.tick();
    const recovered = await ctx.deps.matches.requireMatch(match.id);
    expect(recovered.message_id).toBeGreaterThan(0);
    expect(recovered.panel_kind).toBe('DRAFT');

    const deck = await currentDeck(match.id);
    expect((await ctx.deps.draft.claimCard(match.id, 301, deck.position)).kind).toBe('claimed');
    await ctx.db
      .updateTable('match_deck')
      .set({ claim_window_ends_at: addSeconds(new Date(), -1) })
      .where('id', '=', deck.id)
      .execute();
    await ctx.deps.draft.tick();
    expect((await awardCounts(match.id)).a).toBe(1);
  });
});
