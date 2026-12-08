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
import { auctionKeyboard } from '../../src/keyboards/draft.js';
import { DraftService } from '../../src/services/draft-service.js';

const describeDb = hasTestDatabase() ? describe : describe.skip;
const GROUP = -1000000000040;

interface AuctionSetup {
  match: MatchRow;
  auctionId: number;
  position: number;
  a: UserRow;
  b: UserRow;
}

describeDb('auction engine and settlement (MySQL integration)', () => {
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

  async function setupAuction(): Promise<AuctionSetup> {
    await seedCards(ctx, 12);
    const a = await createUser(ctx.deps.users, 401, 'A');
    const b = await createUser(ctx.deps.users, 402, 'B');
    const lobby = await ctx.deps.matches.createChallenge({
      chat: { id: GROUP, title: 'Auction Arena', type: 'supergroup' },
      challenger: a,
      threadId: null,
    });
    await ctx.deps.matches.acceptMatch(lobby.id, b);
    const match = await ctx.deps.draft.startMatch(lobby.id);
    const deck = await ctx.db
      .selectFrom('match_deck')
      .selectAll()
      .where('match_id', '=', match.id)
      .where('status', '=', 'PRESENTED')
      .executeTakeFirstOrThrow();
    await ctx.deps.draft.claimCard(match.id, 401, deck.position);
    await ctx.deps.draft.claimCard(match.id, 402, deck.position);
    const auction = await ctx.db
      .selectFrom('auctions')
      .selectAll()
      .where('match_id', '=', match.id)
      .executeTakeFirstOrThrow();
    return { match, auctionId: auction.id, position: deck.position, a, b };
  }

  async function auctionRow(auctionId: number) {
    return ctx.db
      .selectFrom('auctions')
      .selectAll()
      .where('id', '=', auctionId)
      .executeTakeFirstOrThrow();
  }

  async function budget(matchId: number, userId: number) {
    return ctx.db
      .selectFrom('match_budgets')
      .selectAll()
      .where('match_id', '=', matchId)
      .where('user_id', '=', userId)
      .executeTakeFirstOrThrow();
  }

  async function expireAuction(auctionId: number): Promise<void> {
    await ctx.db
      .updateTable('auctions')
      .set({
        ends_at: addSeconds(new Date(), -2),
        max_ends_at: addSeconds(new Date(), -1),
      })
      .where('id', '=', auctionId)
      .execute();
  }

  it('accepts +1, +5, and +10 counterbids without charging early', async () => {
    const setup = await setupAuction();
    const initialAuction = await auctionRow(setup.auctionId);
    const hardDeadline = initialAuction.max_ends_at?.getTime();
    expect((await ctx.deps.draft.placeBid(setup.match.id, setup.auctionId, 401, 1)).kind).toBe(
      'bid',
    );
    let auction = await auctionRow(setup.auctionId);
    expect(auction.current_bid).toBe(1);
    expect(auction.current_bidder_id).toBe(401);
    expect(auction.max_ends_at?.getTime()).toBe(hardDeadline);
    expect(auction.ends_at?.getTime()).toBeLessThanOrEqual(hardDeadline ?? 0);

    expect((await ctx.deps.draft.placeBid(setup.match.id, setup.auctionId, 402, 5)).kind).toBe(
      'bid',
    );
    auction = await auctionRow(setup.auctionId);
    expect(auction.current_bid).toBe(6);
    expect(auction.current_bidder_id).toBe(402);

    expect((await ctx.deps.draft.placeBid(setup.match.id, setup.auctionId, 401, 10)).kind).toBe(
      'bid',
    );
    auction = await auctionRow(setup.auctionId);
    expect(auction.current_bid).toBe(16);
    expect(auction.current_bidder_id).toBe(401);

    expect((await budget(setup.match.id, 401)).remaining_shards).toBe(50);
    expect((await budget(setup.match.id, 402)).remaining_shards).toBe(50);
    const bids = await ctx.db
      .selectFrom('auction_bids')
      .selectAll()
      .where('auction_id', '=', setup.auctionId)
      .orderBy('id', 'asc')
      .execute();
    expect(bids.map((bid) => bid.amount)).toEqual([1, 6, 16]);
  });

  it('rejects invalid increments, self-overbids, stale auctions, and unaffordable bids', async () => {
    const setup = await setupAuction();
    await expect(
      ctx.deps.draft.placeBid(setup.match.id, setup.auctionId, 401, 3),
    ).rejects.toMatchObject({ code: 'INVALID_BID' });

    await ctx.deps.draft.placeBid(setup.match.id, setup.auctionId, 401, 10);
    await expect(
      ctx.deps.draft.placeBid(setup.match.id, setup.auctionId, 401, 1),
    ).rejects.toMatchObject({ code: 'ALREADY_LEADING' });

    await expect(
      ctx.deps.draft.placeBid(setup.match.id, setup.auctionId + 999, 402, 1),
    ).rejects.toMatchObject({ code: 'AUCTION_NOT_OPEN' });

    const outsider = await createUser(ctx.deps.users, 499, 'Outsider');
    await expect(
      ctx.deps.draft.placeBid(setup.match.id, setup.auctionId, outsider.telegram_id, 1),
    ).rejects.toMatchObject({ code: 'NOT_PARTICIPANT' });

    await ctx.db
      .updateTable('match_budgets')
      .set({ remaining_shards: 5 })
      .where('match_id', '=', setup.match.id)
      .where('user_id', '=', 402)
      .execute();
    await expect(
      ctx.deps.draft.placeBid(setup.match.id, setup.auctionId, 402, 10),
    ).rejects.toMatchObject({ code: 'INSUFFICIENT_SHARDS' });
    expect((await budget(setup.match.id, 402)).remaining_shards).toBe(5);
  });

  it('awards a no-bid auction to the first claimer for free', async () => {
    const setup = await setupAuction();
    await expireAuction(setup.auctionId);
    expect(await ctx.deps.draft.settleAuction(setup.auctionId)).toBe(true);

    const auction = await auctionRow(setup.auctionId);
    expect(auction.state).toBe('SETTLED');
    expect(auction.winner_id).toBe(401);
    expect(auction.winning_bid).toBe(0);
    expect((await budget(setup.match.id, 401)).remaining_shards).toBe(50);

    const award = await ctx.db
      .selectFrom('match_cards')
      .selectAll()
      .where('match_id', '=', setup.match.id)
      .executeTakeFirstOrThrow();
    expect(award.owner_user_id).toBe(401);
    expect(award.acquisition_type).toBe('claim');
    expect(award.acquisition_price).toBe(0);
    const nextDeck = await ctx.db
      .selectFrom('match_deck')
      .selectAll()
      .where('match_id', '=', setup.match.id)
      .where('status', '=', 'PRESENTED')
      .executeTakeFirst();
    expect(nextDeck?.position).toBe(1);
  });

  it('settles to the highest bidder and deducts exactly once', async () => {
    const setup = await setupAuction();
    await ctx.deps.draft.placeBid(setup.match.id, setup.auctionId, 402, 5);
    await expireAuction(setup.auctionId);
    expect(await ctx.deps.draft.settleAuction(setup.auctionId)).toBe(true);

    const auction = await auctionRow(setup.auctionId);
    expect(auction.winner_id).toBe(402);
    expect(auction.winning_bid).toBe(5);
    expect((await budget(setup.match.id, 402)).remaining_shards).toBe(45);
    expect((await budget(setup.match.id, 401)).remaining_shards).toBe(50);

    const award = await ctx.db
      .selectFrom('match_cards')
      .selectAll()
      .where('match_id', '=', setup.match.id)
      .executeTakeFirstOrThrow();
    expect(award).toMatchObject({
      owner_user_id: 402,
      acquisition_type: 'auction',
      acquisition_price: 5,
      auction_id: setup.auctionId,
    });
    const transactions = await ctx.db
      .selectFrom('match_card_transactions')
      .selectAll()
      .where('match_id', '=', setup.match.id)
      .execute();
    expect(transactions).toHaveLength(1);
    expect(transactions[0]?.balance_after).toBe(45);
  });

  it('settles immediately when the trailing player cannot make a legal counterbid', async () => {
    const setup = await setupAuction();
    await ctx.db
      .updateTable('match_budgets')
      .set({ remaining_shards: 5 })
      .where('match_id', '=', setup.match.id)
      .where('user_id', '=', 402)
      .execute();

    const result = await ctx.deps.draft.placeBid(setup.match.id, setup.auctionId, 401, 10);
    expect(result.kind).toBe('settled');
    const auction = await auctionRow(setup.auctionId);
    expect(auction.state).toBe('SETTLED');
    expect(auction.winner_id).toBe(401);
    expect(auction.winning_bid).toBe(10);
    expect((await budget(setup.match.id, 401)).remaining_shards).toBe(40);
  });

  it('enforces the maximum duration and rejects late bids', async () => {
    const setup = await setupAuction();
    await ctx.db
      .updateTable('auctions')
      .set({
        ends_at: addSeconds(new Date(), 20),
        max_ends_at: addSeconds(new Date(), -1),
      })
      .where('id', '=', setup.auctionId)
      .execute();
    await expect(
      ctx.deps.draft.placeBid(setup.match.id, setup.auctionId, 401, 1),
    ).rejects.toMatchObject({ code: 'AUCTION_ENDED' });
    expect(await ctx.deps.draft.settleAuction(setup.auctionId)).toBe(true);
    expect((await auctionRow(setup.auctionId)).state).toBe('SETTLED');
  });

  it('makes settlement idempotent, including concurrent workers', async () => {
    const setup = await setupAuction();
    await ctx.deps.draft.placeBid(setup.match.id, setup.auctionId, 402, 10);
    await expireAuction(setup.auctionId);
    const results = await Promise.all([
      ctx.deps.draft.settleAuction(setup.auctionId),
      ctx.deps.draft.settleAuction(setup.auctionId),
    ]);
    expect(results.filter(Boolean)).toHaveLength(1);

    const awards = await ctx.db
      .selectFrom('match_cards')
      .selectAll()
      .where('match_id', '=', setup.match.id)
      .execute();
    expect(awards).toHaveLength(1);
    expect((await budget(setup.match.id, 402)).remaining_shards).toBe(40);
    expect(
      await ctx.db
        .selectFrom('match_card_transactions')
        .select('id')
        .where('match_id', '=', setup.match.id)
        .execute(),
    ).toHaveLength(1);
  });

  it('handles simultaneous bids without overspending or duplicate leadership', async () => {
    const setup = await setupAuction();
    const results = await Promise.allSettled([
      ctx.deps.draft.placeBid(setup.match.id, setup.auctionId, 401, 1),
      ctx.deps.draft.placeBid(setup.match.id, setup.auctionId, 402, 1),
    ]);
    expect(results.every((result) => result.status === 'fulfilled')).toBe(true);

    const auction = await auctionRow(setup.auctionId);
    expect(auction.state).toBe('OPEN');
    expect(auction.current_bid).toBe(2);
    expect([401, 402]).toContain(auction.current_bidder_id);
    const bids = await ctx.db
      .selectFrom('auction_bids')
      .select('id')
      .where('auction_id', '=', setup.auctionId)
      .execute();
    expect(bids).toHaveLength(2);
    expect((await budget(setup.match.id, 401)).remaining_shards).toBe(50);
    expect((await budget(setup.match.id, 402)).remaining_shards).toBe(50);
  });

  it('settles an overdue auction through the scheduler after a restart', async () => {
    const setup = await setupAuction();
    await ctx.deps.draft.placeBid(setup.match.id, setup.auctionId, 402, 5);
    await expireAuction(setup.auctionId);
    const restarted = new DraftService(
      ctx.db,
      ctx.deps.cards,
      ctx.notifier,
      ctx.config,
      ctx.deps.logger,
    );
    await restarted.tick();
    const auction = await auctionRow(setup.auctionId);
    expect(auction.state).toBe('SETTLED');
    expect(auction.winner_id).toBe(402);
    expect((await budget(setup.match.id, 402)).remaining_shards).toBe(45);
    const awards = await ctx.db
      .selectFrom('match_cards')
      .select('id')
      .where('match_id', '=', setup.match.id)
      .execute();
    expect(awards).toHaveLength(1);
  });

  it('completes a full draft through nine auctions and the final auto-award', async () => {
    const setup = await setupAuction();
    let match = setup.match;
    let pendingAuction = setup.auctionId;
    let round = 0;

    while (round < 10) {
      match = await ctx.deps.matches.requireMatch(match.id);
      if (match.state === 'READY_FOR_BATTLE') break;

      const deck = await ctx.db
        .selectFrom('match_deck')
        .selectAll()
        .where('match_id', '=', match.id)
        .where('status', 'in', ['PRESENTED', 'AUCTION'])
        .executeTakeFirst();
      if (!deck) break;
      if (round > 0) {
        await ctx.deps.draft.claimCard(match.id, 401, deck.position);
        await ctx.deps.draft.claimCard(match.id, 402, deck.position);
        const auction = await ctx.db
          .selectFrom('auctions')
          .selectAll()
          .where('match_id', '=', match.id)
          .where('card_position', '=', deck.position)
          .executeTakeFirstOrThrow();
        pendingAuction = auction.id;
      }

      const winner = round % 2 === 0 ? 401 : 402;
      await ctx.deps.draft.placeBid(match.id, pendingAuction, winner, 1);
      await ctx.db
        .updateTable('auctions')
        .set({
          ends_at: addSeconds(new Date(), -2),
          max_ends_at: addSeconds(new Date(), -1),
        })
        .where('id', '=', pendingAuction)
        .execute();
      await ctx.deps.draft.settleAuction(pendingAuction);
      round += 1;
    }

    match = await ctx.deps.matches.requireMatch(match.id);
    expect(match.state).toBe('READY_FOR_BATTLE');
    const awards = await ctx.db
      .selectFrom('match_cards')
      .selectAll()
      .where('match_id', '=', match.id)
      .execute();
    expect(awards).toHaveLength(10);
    expect(awards.filter((row) => row.owner_user_id === 401)).toHaveLength(5);
    expect(awards.filter((row) => row.owner_user_id === 402)).toHaveLength(5);
    expect(awards.filter((row) => row.acquisition_type === 'auction')).toHaveLength(9);
    expect(awards.filter((row) => row.acquisition_type === 'auto')).toHaveLength(1);
    expect((await budget(match.id, 401)).remaining_shards).toBe(45);
    expect((await budget(match.id, 402)).remaining_shards).toBe(46);
    const view = await ctx.deps.draft.loadView(match.id);
    expect(view?.teams[0]?.cards).toHaveLength(5);
    expect(view?.teams[1]?.cards).toHaveLength(5);
  });

  it('hides bid increments the trailing player cannot afford', async () => {
    const setup = await setupAuction();
    await ctx.db
      .updateTable('match_budgets')
      .set({ remaining_shards: 12 })
      .where('match_id', '=', setup.match.id)
      .where('user_id', '=', 402)
      .execute();
    await ctx.deps.draft.placeBid(setup.match.id, setup.auctionId, 401, 10);
    const view = await ctx.deps.draft.loadView(setup.match.id);
    expect(view).not.toBeNull();
    const keyboard = view ? auctionKeyboard(view) : undefined;
    const buttons = keyboard?.inline_keyboard.flat() ?? [];
    expect(buttons.map((button) => button.text)).toEqual(['+1 ◆']);
  });
});
