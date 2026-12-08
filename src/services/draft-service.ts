import type { AppConfig } from '../config/env.js';
import type { Database } from '../database/client.js';
import type {
  AuctionRow,
  MatchCardRow,
  MatchDeckRow,
  MatchRow,
  UserRow,
} from '../database/types.js';
import {
  AUCTION_BID_INCREMENTS,
  AUCTION_INACTIVITY_SECONDS,
  AUCTION_MAX_SECONDS,
  CLAIM_WINDOW_SECONDS,
  DRAFT_TOTAL_CARDS,
  SHARDS_PER_MATCH,
} from '../game/constants.js';
import type {
  DraftAuctionView,
  DraftCardView,
  DraftPanelContent,
  DraftPlayerView,
  DraftView,
} from '../game/draft-types.js';
import type { MatchNotifier } from '../game/notifier.js';
import { assertTransition } from '../game/state-machine.js';
import { auctionKeyboard, battleBeginKeyboard, draftClaimKeyboard } from '../keyboards/draft.js';
import { ConflictError, ForbiddenError, NotFoundError } from '../shared/errors.js';
import type { Logger } from '../shared/logger.js';
import { addSeconds, now } from '../shared/time.js';
import { telegramErrorDescription } from '../telegram/grammy-api.js';
import type { CardService } from './card-service.js';
import { renderAuctionCaption, renderCompleteCaption, renderDraftCaption } from '../views/draft.js';

const PANEL_LOCK_SECONDS = 15;
const MISSING_MESSAGE = /message to edit not found|MESSAGE_ID_INVALID|message can't be edited/i;

function playerName(user: UserRow): string {
  return [user.first_name, user.last_name ?? ''].filter(Boolean).join(' ').trim() || 'Duelist';
}

function isParticipant(match: MatchRow, userId: number): boolean {
  return match.challenger_id === userId || match.opponent_id === userId;
}

function otherPlayerId(match: MatchRow, userId: number): number {
  return match.challenger_id === userId ? (match.opponent_id ?? 0) : match.challenger_id;
}

function deckToCard(row: MatchDeckRow): DraftCardView {
  return {
    cardId: row.card_id,
    position: row.position,
    name: row.name,
    power: row.power,
    stamina: row.stamina,
    agility: row.agility,
    imageFileId: row.image_file_id,
  };
}

function minDate(left: Date, right: Date): Date {
  return left.getTime() <= right.getTime() ? left : right;
}

export interface DraftActionResult {
  kind: 'claimed' | 'already_claimed' | 'auction_started' | 'bid' | 'settled';
}

export class DraftService {
  constructor(
    private readonly db: Database,
    private readonly cards: CardService,
    private readonly notifier: MatchNotifier,
    private readonly config: AppConfig,
    private readonly logger: Logger,
  ) {}

  async startMatch(matchId: number): Promise<MatchRow> {
    await this.db.transaction().execute(async (trx) => {
      const match = await trx
        .selectFrom('matches')
        .selectAll()
        .where('id', '=', matchId)
        .forUpdate()
        .executeTakeFirst();
      if (!match) throw new NotFoundError('Match was not found');
      if (!match.opponent_id) {
        throw new ConflictError(
          'Match does not have two participants',
          undefined,
          'MATCH_NOT_READY',
        );
      }
      if (match.state === 'CARD_DRAFT' || match.state === 'READY_FOR_BATTLE') {
        return { match, created: false };
      }
      if (match.state !== 'MATCH_ACCEPTED') {
        throw new ConflictError('Match is not ready for the draft', undefined, 'MATCH_NOT_READY');
      }

      const existingDeck = await trx
        .selectFrom('match_deck')
        .select((eb) => eb.fn.countAll<number>().as('count'))
        .where('match_id', '=', matchId)
        .executeTakeFirst();
      if (Number(existingDeck?.count ?? 0) > 0) {
        await trx
          .updateTable('matches')
          .set({ state: 'CARD_DRAFT', updated_at: now() })
          .where('id', '=', matchId)
          .where('state', '=', 'MATCH_ACCEPTED')
          .execute();
        return { match: { ...match, state: 'CARD_DRAFT' }, created: false };
      }

      const selected = await this.cards.sampleActiveCards(DRAFT_TOTAL_CARDS, trx as Database);
      const current = now();

      await trx
        .insertInto('match_budgets')
        .values([
          {
            match_id: matchId,
            user_id: match.challenger_id,
            initial_shards: SHARDS_PER_MATCH,
            remaining_shards: SHARDS_PER_MATCH,
            reserved_shards: 0,
          },
          {
            match_id: matchId,
            user_id: match.opponent_id,
            initial_shards: SHARDS_PER_MATCH,
            remaining_shards: SHARDS_PER_MATCH,
            reserved_shards: 0,
          },
        ])
        .ignore()
        .execute();

      await trx
        .insertInto('match_deck')
        .values(
          selected.map((card, position) => ({
            match_id: matchId,
            card_id: card.id,
            position,
            name: card.name,
            power: card.power,
            stamina: card.stamina,
            agility: card.agility,
            image_file_id: card.image_file_id,
            image_file_unique_id: card.image_file_unique_id,
            status: position === 0 ? 'PRESENTED' : 'PENDING',
            claim_window_ends_at: position === 0 ? addSeconds(current, CLAIM_WINDOW_SECONDS) : null,
            presented_at: position === 0 ? current : null,
          })),
        )
        .execute();

      await trx
        .updateTable('matches')
        .set({
          state: 'CARD_DRAFT',
          draft_position: 0,
          fallback_user_id: match.challenger_id,
          draft_started_at: current,
          draft_completed_at: null,
          panel_kind: match.message_id ? 'LOBBY' : 'NONE',
          version: match.version + 1,
          updated_at: current,
        })
        .where('id', '=', matchId)
        .where('state', '=', 'MATCH_ACCEPTED')
        .execute();

      assertTransition('MATCH_ACCEPTED', 'CARD_DRAFT');
      await trx
        .insertInto('match_state_events')
        .values({
          match_id: matchId,
          from_state: 'MATCH_ACCEPTED',
          to_state: 'CARD_DRAFT',
          actor_id: null,
          reason: 'draft_initialized',
        })
        .execute();

      const updated = await trx
        .selectFrom('matches')
        .selectAll()
        .where('id', '=', matchId)
        .executeTakeFirstOrThrow();
      return { match: updated, created: true };
    });

    await this.ensurePanel(matchId);
    return this.db
      .selectFrom('matches')
      .selectAll()
      .where('id', '=', matchId)
      .executeTakeFirstOrThrow();
  }

  async claimCard(matchId: number, userId: number, position: number): Promise<DraftActionResult> {
    const outcome = await this.db.transaction().execute(async (trx) => {
      const match = await trx
        .selectFrom('matches')
        .selectAll()
        .where('id', '=', matchId)
        .forUpdate()
        .executeTakeFirst();
      if (!match) throw new NotFoundError('Match was not found');
      if (match.state !== 'CARD_DRAFT') {
        throw new ConflictError('Draft is not active', undefined, 'DRAFT_NOT_ACTIVE');
      }
      if (!isParticipant(match, userId)) {
        throw new ForbiddenError(
          'Only match participants can claim cards',
          undefined,
          'NOT_PARTICIPANT',
        );
      }

      const deck = await trx
        .selectFrom('match_deck')
        .selectAll()
        .where('match_id', '=', matchId)
        .where('position', '=', position)
        .forUpdate()
        .executeTakeFirst();
      const current = now();
      if (
        !deck ||
        deck.status !== 'PRESENTED' ||
        match.draft_position !== position ||
        !deck.claim_window_ends_at ||
        deck.claim_window_ends_at.getTime() <= current.getTime()
      ) {
        throw new ConflictError('The claim window is closed', undefined, 'CLAIM_CLOSED');
      }

      const awardCount = await this.countUserAwards(trx as Database, matchId, userId);
      if (awardCount >= 5) {
        throw new ConflictError('This duelist already owns five cards', undefined, 'CARD_LIMIT');
      }

      const inserted = await trx
        .insertInto('match_claims')
        .values({ match_id: matchId, card_position: position, user_id: userId })
        .ignore()
        .executeTakeFirst();
      if (Number(inserted.numInsertedOrUpdatedRows ?? 0) === 0) {
        return { kind: 'already_claimed' as const };
      }

      const claims = await trx
        .selectFrom('match_claims')
        .selectAll()
        .where('match_id', '=', matchId)
        .where('card_position', '=', position)
        .orderBy('id', 'asc')
        .execute();

      if (claims.length >= 2) {
        const firstClaimer = claims[0]?.user_id;
        if (!firstClaimer) throw new Error('Claims are missing their first claimer');
        await this.startAuctionInTransaction(trx as Database, match, deck, firstClaimer, current);
        return { kind: 'auction_started' as const };
      }

      await trx
        .updateTable('matches')
        .set({ updated_at: current })
        .where('id', '=', matchId)
        .execute();
      return { kind: 'claimed' as const };
    });

    await this.renderMatch(matchId);
    return outcome;
  }

  async placeBid(
    matchId: number,
    auctionId: number,
    userId: number,
    increment: number,
  ): Promise<DraftActionResult> {
    if (!(AUCTION_BID_INCREMENTS as readonly number[]).includes(increment)) {
      throw new ConflictError('Invalid bid increment', undefined, 'INVALID_BID');
    }

    const outcome = await this.db.transaction().execute(async (trx) => {
      const match = await trx
        .selectFrom('matches')
        .selectAll()
        .where('id', '=', matchId)
        .forUpdate()
        .executeTakeFirst();
      if (!match) throw new NotFoundError('Match was not found');
      if (match.state !== 'CARD_DRAFT') {
        throw new ConflictError('Draft is not active', undefined, 'DRAFT_NOT_ACTIVE');
      }
      if (!isParticipant(match, userId)) {
        throw new ForbiddenError('Only match participants can bid', undefined, 'NOT_PARTICIPANT');
      }

      const auction = await trx
        .selectFrom('auctions')
        .selectAll()
        .where('id', '=', auctionId)
        .where('match_id', '=', matchId)
        .forUpdate()
        .executeTakeFirst();
      if (!auction || auction.state !== 'OPEN') {
        throw new ConflictError('Auction is not open', undefined, 'AUCTION_NOT_OPEN');
      }

      const current = now();
      const endsAt = auction.ends_at ?? auction.max_ends_at;
      const maxEndsAt = auction.max_ends_at ?? auction.ends_at;
      if (
        !endsAt ||
        !maxEndsAt ||
        current.getTime() >= endsAt.getTime() ||
        current.getTime() >= maxEndsAt.getTime()
      ) {
        throw new ConflictError('Auction has ended', undefined, 'AUCTION_ENDED');
      }
      if (auction.current_bidder_id === userId) {
        throw new ConflictError(
          'The leading duelist cannot outbid themselves',
          undefined,
          'ALREADY_LEADING',
        );
      }

      const deck = await trx
        .selectFrom('match_deck')
        .selectAll()
        .where('match_id', '=', matchId)
        .where('position', '=', auction.card_position)
        .forUpdate()
        .executeTakeFirst();
      if (
        !deck ||
        deck.status !== 'AUCTION' ||
        deck.position !== match.draft_position ||
        auction.card_position !== deck.position
      ) {
        throw new ConflictError('Auction card is not active', undefined, 'AUCTION_NOT_OPEN');
      }

      const budgets = await this.lockBudgets(trx as Database, matchId, [
        match.challenger_id,
        match.opponent_id ?? 0,
      ]);
      const budget = budgets.get(userId);
      if (!budget) throw new Error('Bidder budget is missing');
      const newBid = auction.current_bid + increment;
      if (newBid > budget.remaining_shards) {
        throw new ConflictError(
          'Bid exceeds the remaining balance',
          undefined,
          'INSUFFICIENT_SHARDS',
        );
      }

      await trx
        .insertInto('auction_bids')
        .values({ auction_id: auctionId, user_id: userId, amount: newBid })
        .execute();

      const nextEndsAt = minDate(addSeconds(current, AUCTION_INACTIVITY_SECONDS), maxEndsAt);
      const updatedAuction: AuctionRow = {
        ...auction,
        current_bid: newBid,
        current_bidder_id: userId,
        ends_at: nextEndsAt,
        version: auction.version + 1,
      };
      await trx
        .updateTable('auctions')
        .set({
          current_bid: newBid,
          current_bidder_id: userId,
          ends_at: nextEndsAt,
          version: auction.version + 1,
          updated_at: current,
        })
        .where('id', '=', auctionId)
        .execute();

      const otherId = otherPlayerId(match, userId);
      const otherBudget = budgets.get(otherId);
      const canCounter = Boolean(otherBudget && otherBudget.remaining_shards >= newBid + 1);
      if (!canCounter) {
        await this.settleAuctionInTransaction(
          trx as Database,
          match,
          updatedAuction,
          deck,
          userId,
          newBid,
          current,
        );
        return { kind: 'settled' as const };
      }

      await trx
        .updateTable('matches')
        .set({ version: match.version + 1, updated_at: current })
        .where('id', '=', matchId)
        .execute();
      return { kind: 'bid' as const };
    });

    await this.renderMatch(matchId);
    return outcome;
  }

  async resolveClaimWindow(matchId: number): Promise<boolean> {
    const changed = await this.db.transaction().execute(async (trx) => {
      const match = await trx
        .selectFrom('matches')
        .selectAll()
        .where('id', '=', matchId)
        .forUpdate()
        .executeTakeFirst();
      if (!match || match.state !== 'CARD_DRAFT' || !match.opponent_id) return false;
      const opponentId = match.opponent_id;

      const deck = await trx
        .selectFrom('match_deck')
        .selectAll()
        .where('match_id', '=', matchId)
        .where('position', '=', match.draft_position)
        .forUpdate()
        .executeTakeFirst();
      const current = now();
      if (
        !deck ||
        deck.status !== 'PRESENTED' ||
        !deck.claim_window_ends_at ||
        deck.claim_window_ends_at.getTime() > current.getTime()
      ) {
        return false;
      }

      const claims = await trx
        .selectFrom('match_claims')
        .selectAll()
        .where('match_id', '=', matchId)
        .where('card_position', '=', deck.position)
        .orderBy('id', 'asc')
        .execute();

      if (claims.length >= 2) {
        const firstClaimer = claims[0]?.user_id;
        if (!firstClaimer) throw new Error('Claims are missing their first claimer');
        await this.startAuctionInTransaction(trx as Database, match, deck, firstClaimer, current);
        return true;
      }

      let ownerId: number;
      let acquisitionType: 'claim' | 'fallback';
      if (claims.length === 1 && claims[0]) {
        ownerId = claims[0].user_id;
        acquisitionType = 'claim';
      } else {
        const counts = await this.teamCounts(trx as Database, matchId);
        const challengerCount = counts.get(match.challenger_id) ?? 0;
        const opponentCount = counts.get(match.opponent_id ?? 0) ?? 0;
        if (challengerCount === opponentCount) {
          const preferred =
            match.fallback_user_id === opponentId ? opponentId : match.challenger_id;
          const alternate = preferred === match.challenger_id ? opponentId : match.challenger_id;
          ownerId = (counts.get(preferred) ?? 0) < 5 ? preferred : alternate;
          await trx
            .updateTable('matches')
            .set({
              fallback_user_id: ownerId === match.challenger_id ? opponentId : match.challenger_id,
              updated_at: current,
            })
            .where('id', '=', matchId)
            .execute();
        } else {
          ownerId = challengerCount < opponentCount ? match.challenger_id : opponentId;
        }
        acquisitionType = 'fallback';
      }

      await this.awardCardInTransaction(
        trx as Database,
        match,
        deck,
        ownerId,
        acquisitionType,
        0,
        null,
        current,
      );
      await this.advanceDraftInTransaction(trx as Database, match, deck.position + 1, current);
      return true;
    });

    if (changed) await this.renderMatch(matchId);
    return changed;
  }

  async settleAuction(auctionId: number): Promise<boolean> {
    const candidate = await this.db
      .selectFrom('auctions')
      .select(['id', 'match_id'])
      .where('id', '=', auctionId)
      .where('state', '=', 'OPEN')
      .executeTakeFirst();
    if (!candidate) return false;

    const settled = await this.db.transaction().execute(async (trx) => {
      const match = await trx
        .selectFrom('matches')
        .selectAll()
        .where('id', '=', candidate.match_id)
        .forUpdate()
        .executeTakeFirst();
      if (!match || match.state !== 'CARD_DRAFT') return false;

      const auction = await trx
        .selectFrom('auctions')
        .selectAll()
        .where('id', '=', auctionId)
        .forUpdate()
        .executeTakeFirst();
      if (!auction || auction.state !== 'OPEN') return false;

      const deck = await trx
        .selectFrom('match_deck')
        .selectAll()
        .where('match_id', '=', match.id)
        .where('position', '=', auction.card_position)
        .forUpdate()
        .executeTakeFirst();
      if (!deck || deck.status !== 'AUCTION') return false;

      const current = now();
      const maxEndsAt = auction.max_ends_at ?? auction.ends_at;
      const endsAt = auction.ends_at ?? auction.max_ends_at;
      const due =
        !endsAt ||
        !maxEndsAt ||
        current.getTime() >= endsAt.getTime() ||
        current.getTime() >= maxEndsAt.getTime();

      let canCounter = true;
      if (auction.current_bidder_id !== null && auction.current_bid > 0) {
        const otherId = otherPlayerId(match, auction.current_bidder_id);
        const budgets = await this.lockBudgets(trx as Database, match.id, [
          match.challenger_id,
          match.opponent_id ?? 0,
        ]);
        const other = budgets.get(otherId);
        canCounter = Boolean(other && other.remaining_shards >= auction.current_bid + 1);
      }
      if (!due && (auction.current_bidder_id === null || canCounter)) return false;

      const winnerId = auction.current_bidder_id ?? auction.first_claimer_id;
      if (!winnerId) throw new Error('Auction has no winner or first claimer');
      const price = auction.current_bidder_id ? auction.current_bid : 0;

      await this.settleAuctionInTransaction(
        trx as Database,
        match,
        auction,
        deck,
        winnerId,
        price,
        current,
      );
      return true;
    });

    if (settled) await this.renderMatch(candidate.match_id);
    return settled;
  }

  async tick(): Promise<void> {
    await this.reconcileAcceptedMatches();
    await this.resolveDueClaimWindows();
    await this.settleDueAuctions();
    await this.ensureMissingPanels();
    await this.updateTimers();
  }

  async reconcileOnStartup(): Promise<void> {
    try {
      await this.tick();
    } catch (error) {
      this.logger.error({ err: error }, 'startup draft reconciliation failed');
    }
  }

  async loadView(matchId: number): Promise<DraftView | null> {
    const match = await this.db
      .selectFrom('matches')
      .selectAll()
      .where('id', '=', matchId)
      .executeTakeFirst();
    if (!match || !['CARD_DRAFT', 'READY_FOR_BATTLE'].includes(match.state)) return null;
    if (!match.opponent_id) return null;

    const [challenger, opponent, budgetRows, deck, awards] = await Promise.all([
      this.db
        .selectFrom('users')
        .selectAll()
        .where('telegram_id', '=', match.challenger_id)
        .executeTakeFirst(),
      this.db
        .selectFrom('users')
        .selectAll()
        .where('telegram_id', '=', match.opponent_id)
        .executeTakeFirst(),
      this.db.selectFrom('match_budgets').selectAll().where('match_id', '=', matchId).execute(),
      this.db
        .selectFrom('match_deck')
        .selectAll()
        .where('match_id', '=', matchId)
        .orderBy('position', 'asc')
        .execute(),
      this.db
        .selectFrom('match_cards')
        .selectAll()
        .where('match_id', '=', matchId)
        .where('owner_user_id', 'is not', null)
        .orderBy('team_slot', 'asc')
        .execute(),
    ]);
    if (!challenger || !opponent) return null;

    const budgets = new Map(budgetRows.map((row) => [row.user_id, row.remaining_shards]));
    const deckByCard = new Map(deck.map((row) => [row.card_id, row]));
    const deckByPosition = new Map(deck.map((row) => [row.position, row]));
    const awardsByOwner = (ownerId: number): MatchCardRow[] =>
      awards.filter((row) => row.owner_user_id === ownerId);

    const currentCardRow =
      deck.find(
        (row) =>
          row.position === match.draft_position &&
          (row.status === 'PRESENTED' || row.status === 'AUCTION'),
      ) ?? null;
    const card = currentCardRow ? deckToCard(currentCardRow) : null;
    const lastAwarded = [...deck].reverse().find((row) => row.status === 'AWARDED');
    const displayRow = currentCardRow ?? lastAwarded ?? deck[0] ?? null;

    const claims = currentCardRow
      ? (
          await this.db
            .selectFrom('match_claims')
            .select('user_id')
            .where('match_id', '=', matchId)
            .where('card_position', '=', currentCardRow.position)
            .orderBy('id', 'asc')
            .execute()
        ).map((row) => row.user_id)
      : [];

    let auction: DraftAuctionView | null = null;
    if (currentCardRow?.status === 'AUCTION') {
      const auctionRow = await this.db
        .selectFrom('auctions')
        .selectAll()
        .where('match_id', '=', matchId)
        .where('card_position', '=', currentCardRow.position)
        .where('state', '=', 'OPEN')
        .orderBy('id', 'desc')
        .executeTakeFirst();
      if (auctionRow?.ends_at && auctionRow.max_ends_at) {
        const deadline = minDate(auctionRow.ends_at, auctionRow.max_ends_at);
        auction = {
          id: auctionRow.id,
          currentBid: auctionRow.current_bid,
          currentBidderId: auctionRow.current_bidder_id,
          firstClaimerId: auctionRow.first_claimer_id,
          endsAt: auctionRow.ends_at,
          maxEndsAt: auctionRow.max_ends_at,
          remainingSeconds: (deadline.getTime() - Date.now()) / 1000,
        };
      }
    }

    let remainingSeconds: number | null = null;
    if (currentCardRow?.status === 'PRESENTED' && currentCardRow.claim_window_ends_at) {
      remainingSeconds = (currentCardRow.claim_window_ends_at.getTime() - Date.now()) / 1000;
    } else if (auction) {
      remainingSeconds = auction.remainingSeconds;
    }

    const player = (user: UserRow): DraftPlayerView => ({
      id: user.telegram_id,
      name: playerName(user),
      username: user.username,
      cardsCount: awardsByOwner(user.telegram_id).length,
      balance: budgets.get(user.telegram_id) ?? SHARDS_PER_MATCH,
    });

    const teamCards = (ownerId: number): DraftCardView[] =>
      awardsByOwner(ownerId)
        .map((award) =>
          award.card_position !== null
            ? deckByPosition.get(award.card_position)
            : award.card_id
              ? deckByCard.get(award.card_id)
              : undefined,
        )
        .filter((row): row is MatchDeckRow => Boolean(row))
        .map(deckToCard);

    return {
      matchId: match.id,
      chatId: match.chat_id,
      threadId: match.message_thread_id,
      messageId: match.message_id,
      panelKind: match.panel_kind,
      panelPosition: match.panel_position,
      state: match.state,
      challenger: player(challenger),
      opponent: player(opponent),
      card,
      displayCard: displayRow ? deckToCard(displayRow) : null,
      auction,
      claims,
      remainingSeconds,
      teams: [
        { player: player(challenger), cards: teamCards(challenger.telegram_id) },
        { player: player(opponent), cards: teamCards(opponent.telegram_id) },
      ],
    };
  }

  async ensurePanel(matchId: number): Promise<void> {
    const current = now();
    const leaseUntil = addSeconds(current, PANEL_LOCK_SECONDS);
    const acquired = await this.db
      .updateTable('matches')
      .set({ draft_lock_until: leaseUntil })
      .where('id', '=', matchId)
      .where((eb) =>
        eb.or([eb('draft_lock_until', 'is', null), eb('draft_lock_until', '<', current)]),
      )
      .executeTakeFirst();
    if (Number(acquired.numUpdatedRows) !== 1) return;

    let sentMessageId: number | null = null;
    try {
      const match = await this.db
        .selectFrom('matches')
        .selectAll()
        .where('id', '=', matchId)
        .executeTakeFirst();
      if (!match || !['CARD_DRAFT', 'READY_FOR_BATTLE'].includes(match.state)) return;
      if (match.message_id && match.panel_kind === 'DRAFT') return;

      const view = await this.loadView(matchId);
      if (!view) return;
      const content = this.contentFor(view);
      const sent = await this.notifier.sendDraftPanel(content);
      sentMessageId = sent.message_id;

      let query = this.db
        .updateTable('matches')
        .set({
          message_id: sent.message_id,
          panel_kind: 'DRAFT',
          panel_position: view.card?.position ?? view.displayCard?.position ?? null,
          draft_last_ui_at: now(),
          updated_at: now(),
        })
        .where('id', '=', matchId)
        .where('state', 'in', ['CARD_DRAFT', 'READY_FOR_BATTLE']);
      query = match.message_id
        ? query.where('message_id', '=', match.message_id)
        : query.where('message_id', 'is', null);
      const updated = await query.executeTakeFirst();
      if (Number(updated.numUpdatedRows) !== 1) {
        await this.notifier.deleteMessage(match.chat_id, sent.message_id).catch(() => undefined);
        return;
      }

      if (match.message_id && match.message_id !== sent.message_id) {
        await this.notifier
          .deleteMessage(match.chat_id, match.message_id)
          .catch((error: unknown) =>
            this.logger.warn({ err: error, matchId }, 'failed to delete old lobby message'),
          );
      }
    } catch (error) {
      if (sentMessageId) {
        const match = await this.db
          .selectFrom('matches')
          .select('chat_id')
          .where('id', '=', matchId)
          .executeTakeFirst();
        if (match) {
          await this.notifier.deleteMessage(match.chat_id, sentMessageId).catch(() => undefined);
        }
      }
      throw error;
    } finally {
      await this.db
        .updateTable('matches')
        .set({ draft_lock_until: null })
        .where('id', '=', matchId)
        .execute()
        .catch(() => undefined);
    }
  }

  async renderMatch(matchId: number): Promise<void> {
    const view = await this.loadView(matchId);
    if (!view) return;
    if (!view.messageId || view.panelKind !== 'DRAFT') {
      await this.ensurePanel(matchId);
      return;
    }

    const content = this.contentFor(view);
    try {
      const mediaChanged = Boolean(view.card && view.panelPosition !== view.card.position);
      if (mediaChanged) {
        await this.notifier.editDraftPanelMedia({
          ...content,
          messageId: view.messageId,
        });
      } else {
        await this.notifier.editDraftPanelCaption({
          ...content,
          messageId: view.messageId,
        });
      }
      await this.db
        .updateTable('matches')
        .set({
          panel_position: view.card?.position ?? view.panelPosition,
          draft_last_ui_at: now(),
        })
        .where('id', '=', matchId)
        .execute();
    } catch (error) {
      const description = telegramErrorDescription(error);
      if (MISSING_MESSAGE.test(description)) {
        this.logger.warn({ matchId, description }, 'match panel missing; recreating');
        await this.db
          .updateTable('matches')
          .set({ message_id: null, panel_kind: 'NONE', panel_position: null })
          .where('id', '=', matchId)
          .execute();
        await this.ensurePanel(matchId);
        return;
      }
      this.logger.error({ err: error, matchId }, 'failed to update match panel');
    }
  }

  private contentFor(view: DraftView): DraftPanelContent {
    const imageFileId = view.displayCard?.imageFileId;
    if (!imageFileId) throw new Error(`Match ${view.matchId} has no card image`);
    if (view.state === 'READY_FOR_BATTLE') {
      return {
        chatId: view.chatId,
        threadId: view.threadId,
        imageFileId,
        caption: renderCompleteCaption(view),
        keyboard: battleBeginKeyboard(view.matchId),
      };
    }
    if (view.auction) {
      return {
        chatId: view.chatId,
        threadId: view.threadId,
        imageFileId,
        caption: renderAuctionCaption(view),
        keyboard: auctionKeyboard(view),
      };
    }
    const card = view.card;
    return {
      chatId: view.chatId,
      threadId: view.threadId,
      imageFileId,
      caption: card ? renderDraftCaption(view) : renderCompleteCaption(view),
      keyboard: card ? draftClaimKeyboard(view.matchId, card.position) : undefined,
    };
  }

  private async startAuctionInTransaction(
    executor: Database,
    match: MatchRow,
    deck: MatchDeckRow,
    firstClaimerId: number,
    current: Date,
  ): Promise<AuctionRow> {
    const existing = await executor
      .selectFrom('auctions')
      .selectAll()
      .where('match_id', '=', match.id)
      .where('card_position', '=', deck.position)
      .executeTakeFirst();
    if (existing) return existing;

    const inserted = await executor
      .insertInto('auctions')
      .values({
        match_id: match.id,
        card_id: deck.card_id,
        card_position: deck.position,
        state: 'OPEN',
        current_bid: 0,
        current_bidder_id: null,
        first_claimer_id: firstClaimerId,
        winner_id: null,
        winning_bid: 0,
        ends_at: addSeconds(current, AUCTION_INACTIVITY_SECONDS),
        max_ends_at: addSeconds(current, AUCTION_MAX_SECONDS),
        settled_at: null,
        version: 0,
      })
      .executeTakeFirst();
    const auctionId = Number(inserted.insertId);
    if (!auctionId) throw new Error('Failed to create auction');

    await executor
      .updateTable('match_deck')
      .set({ status: 'AUCTION', claim_window_ends_at: null })
      .where('match_id', '=', match.id)
      .where('position', '=', deck.position)
      .execute();
    await executor
      .updateTable('matches')
      .set({ version: match.version + 1, updated_at: current })
      .where('id', '=', match.id)
      .execute();

    return executor
      .selectFrom('auctions')
      .selectAll()
      .where('id', '=', auctionId)
      .executeTakeFirstOrThrow();
  }

  private async settleAuctionInTransaction(
    executor: Database,
    match: MatchRow,
    auction: AuctionRow,
    deck: MatchDeckRow,
    winnerId: number,
    price: number,
    current: Date,
  ): Promise<void> {
    await executor
      .updateTable('auctions')
      .set({
        state: 'SETTLED',
        winner_id: winnerId,
        winning_bid: price,
        settled_at: current,
        version: auction.version + 1,
        updated_at: current,
      })
      .where('id', '=', auction.id)
      .execute();

    await this.awardCardInTransaction(
      executor,
      match,
      deck,
      winnerId,
      auction.current_bidder_id ? 'auction' : 'claim',
      price,
      auction.current_bidder_id ? auction.id : null,
      current,
    );
    await this.advanceDraftInTransaction(executor, match, deck.position + 1, current);
  }

  private async awardCardInTransaction(
    executor: Database,
    match: MatchRow,
    deck: MatchDeckRow,
    ownerId: number,
    acquisitionType: 'claim' | 'fallback' | 'auto' | 'auction',
    price: number,
    auctionId: number | null,
    current: Date,
  ): Promise<void> {
    if (!isParticipant(match, ownerId)) {
      throw new ForbiddenError('Award owner is not a match participant');
    }
    const awardCount = await this.countUserAwards(executor, match.id, ownerId);
    if (awardCount >= 5) {
      throw new ConflictError('Duelist already owns five cards', undefined, 'CARD_LIMIT');
    }

    const budget = await executor
      .selectFrom('match_budgets')
      .selectAll()
      .where('match_id', '=', match.id)
      .where('user_id', '=', ownerId)
      .forUpdate()
      .executeTakeFirst();
    if (!budget) throw new Error('Match budget is missing');
    if (price > budget.remaining_shards) {
      throw new ConflictError(
        'Insufficient shards for settlement',
        undefined,
        'INSUFFICIENT_SHARDS',
      );
    }
    const balanceAfter = budget.remaining_shards - price;
    if (price > 0) {
      const deducted = await executor
        .updateTable('match_budgets')
        .set({ remaining_shards: balanceAfter, updated_at: current })
        .where('match_id', '=', match.id)
        .where('user_id', '=', ownerId)
        .where('remaining_shards', '>=', price)
        .executeTakeFirst();
      if (Number(deducted.numUpdatedRows) !== 1) {
        throw new ConflictError('Budget settlement failed', undefined, 'INSUFFICIENT_SHARDS');
      }
    }

    try {
      await executor
        .insertInto('match_cards')
        .values({
          match_id: match.id,
          card_id: deck.card_id,
          card_position: deck.position,
          owner_user_id: ownerId,
          team_slot: awardCount + 1,
          acquisition_type: acquisitionType,
          acquisition_price: price,
          auction_id: auctionId,
          acquired_at: current,
        })
        .execute();
      await executor
        .insertInto('match_card_transactions')
        .values({
          match_id: match.id,
          card_id: deck.card_id,
          card_position: deck.position,
          user_id: ownerId,
          acquisition_type: acquisitionType,
          price,
          auction_id: auctionId,
          balance_after: balanceAfter,
        })
        .execute();
    } catch (error) {
      if (error instanceof Error) throw error;
      throw new ConflictError('Card assignment failed', undefined, 'CARD_ALREADY_AWARDED');
    }

    const updated = await executor
      .updateTable('match_deck')
      .set({
        status: 'AWARDED',
        awarded_to: ownerId,
        award_type: acquisitionType,
        price,
        awarded_at: current,
      })
      .where('match_id', '=', match.id)
      .where('position', '=', deck.position)
      .where('status', '!=', 'AWARDED')
      .executeTakeFirst();
    if (Number(updated.numUpdatedRows) !== 1) {
      throw new ConflictError('Card was already awarded', undefined, 'CARD_ALREADY_AWARDED');
    }
  }

  private async advanceDraftInTransaction(
    executor: Database,
    match: MatchRow,
    nextPosition: number,
    current: Date,
  ): Promise<void> {
    let cursor = nextPosition;
    while (true) {
      const counts = await this.teamCounts(executor, match.id);
      const challengerCount = counts.get(match.challenger_id) ?? 0;
      const opponentCount = counts.get(match.opponent_id ?? 0) ?? 0;

      if (challengerCount >= 5 && opponentCount >= 5) {
        await this.verifyDraftCompletion(executor, match);
        assertTransition('CARD_DRAFT', 'READY_FOR_BATTLE');
        await executor
          .updateTable('matches')
          .set({
            state: 'READY_FOR_BATTLE',
            draft_position: 10,
            draft_completed_at: current,
            version: match.version + 1,
            updated_at: current,
          })
          .where('id', '=', match.id)
          .where('state', '=', 'CARD_DRAFT')
          .execute();
        await executor
          .insertInto('match_state_events')
          .values({
            match_id: match.id,
            from_state: 'CARD_DRAFT',
            to_state: 'READY_FOR_BATTLE',
            actor_id: null,
            reason: 'draft_completed',
          })
          .execute();
        return;
      }

      if (cursor >= DRAFT_TOTAL_CARDS) {
        throw new Error(`Draft ${match.id} exhausted before both teams completed`);
      }

      const deck = await executor
        .selectFrom('match_deck')
        .selectAll()
        .where('match_id', '=', match.id)
        .where('position', '=', cursor)
        .forUpdate()
        .executeTakeFirst();
      if (!deck) throw new Error(`Deck card ${cursor} is missing`);

      if (challengerCount >= 5 || opponentCount >= 5) {
        const ownerId = challengerCount >= 5 ? (match.opponent_id ?? 0) : match.challenger_id;
        await this.awardCardInTransaction(executor, match, deck, ownerId, 'auto', 0, null, current);
        cursor += 1;
        continue;
      }

      await executor
        .updateTable('match_deck')
        .set({
          status: 'PRESENTED',
          presented_at: current,
          claim_window_ends_at: addSeconds(current, CLAIM_WINDOW_SECONDS),
        })
        .where('match_id', '=', match.id)
        .where('position', '=', cursor)
        .where('status', '=', 'PENDING')
        .execute();
      await executor
        .updateTable('matches')
        .set({
          draft_position: cursor,
          version: match.version + 1,
          updated_at: current,
        })
        .where('id', '=', match.id)
        .execute();
      return;
    }
  }

  private async verifyDraftCompletion(executor: Database, match: MatchRow): Promise<void> {
    if (!match.opponent_id) throw new Error('Completion requires two participants');
    const [awards, budgets, transactions] = await Promise.all([
      executor.selectFrom('match_cards').selectAll().where('match_id', '=', match.id).execute(),
      executor.selectFrom('match_budgets').selectAll().where('match_id', '=', match.id).execute(),
      executor
        .selectFrom('match_card_transactions')
        .selectAll()
        .where('match_id', '=', match.id)
        .execute(),
    ]);

    if (awards.length !== DRAFT_TOTAL_CARDS) {
      throw new Error(`Draft ${match.id} completed with ${awards.length} assignments`);
    }
    if (new Set(awards.map((row) => row.card_id)).size !== DRAFT_TOTAL_CARDS) {
      throw new Error(`Draft ${match.id} contains duplicate card IDs`);
    }
    if (
      new Set(awards.map((row) => row.card_position)).size !== DRAFT_TOTAL_CARDS ||
      awards.some((row) => row.card_position === null)
    ) {
      throw new Error(`Draft ${match.id} contains duplicate or missing positions`);
    }
    for (const userId of [match.challenger_id, match.opponent_id]) {
      const mine = awards.filter((row) => row.owner_user_id === userId);
      if (mine.length !== 5) {
        throw new Error(`Draft ${match.id} gives user ${userId} ${mine.length} cards`);
      }
      const slots = new Set(mine.map((row) => row.team_slot));
      if (slots.size !== 5 || !mine.every((row) => row.team_slot !== null)) {
        throw new Error(`Draft ${match.id} has invalid team slots for user ${userId}`);
      }
    }
    if (awards.some((row) => row.owner_user_id === null)) {
      throw new Error(`Draft ${match.id} has an unowned card`);
    }

    if (budgets.length !== 2) throw new Error(`Draft ${match.id} budget rows are incomplete`);
    for (const budget of budgets) {
      if (
        budget.remaining_shards < 0 ||
        budget.remaining_shards > budget.initial_shards ||
        budget.initial_shards !== SHARDS_PER_MATCH
      ) {
        throw new Error(`Draft ${match.id} has an invalid budget`);
      }
    }
    const spent = budgets.reduce(
      (total, budget) => total + (budget.initial_shards - budget.remaining_shards),
      0,
    );
    const transactionTotal = transactions.reduce((total, row) => total + row.price, 0);
    if (transactions.length !== DRAFT_TOTAL_CARDS || transactionTotal !== spent) {
      throw new Error(`Draft ${match.id} transaction ledger does not match budgets`);
    }
  }

  private async countUserAwards(
    executor: Database,
    matchId: number,
    userId: number,
  ): Promise<number> {
    const rows = await executor
      .selectFrom('match_cards')
      .select('owner_user_id')
      .where('match_id', '=', matchId)
      .where('owner_user_id', '=', userId)
      .execute();
    return rows.length;
  }

  private async teamCounts(executor: Database, matchId: number): Promise<Map<number, number>> {
    const rows = await executor
      .selectFrom('match_cards')
      .select('owner_user_id')
      .where('match_id', '=', matchId)
      .where('owner_user_id', 'is not', null)
      .execute();
    const counts = new Map<number, number>();
    for (const row of rows) {
      if (row.owner_user_id === null) continue;
      counts.set(row.owner_user_id, (counts.get(row.owner_user_id) ?? 0) + 1);
    }
    return counts;
  }

  private async lockBudgets(executor: Database, matchId: number, userIds: number[]) {
    const rows = await executor
      .selectFrom('match_budgets')
      .selectAll()
      .where('match_id', '=', matchId)
      .where(
        'user_id',
        'in',
        [...new Set(userIds)].sort((left, right) => left - right),
      )
      .orderBy('user_id', 'asc')
      .forUpdate()
      .execute();
    return new Map(rows.map((row) => [row.user_id, row]));
  }

  private async reconcileAcceptedMatches(): Promise<void> {
    if ((await this.cards.countActive()) < DRAFT_TOTAL_CARDS) return;
    const rows = await this.db
      .selectFrom('matches')
      .select(['id'])
      .where('state', '=', 'MATCH_ACCEPTED')
      .orderBy('accepted_at', 'asc')
      .limit(10)
      .execute();
    for (const row of rows) {
      try {
        await this.startMatch(row.id);
      } catch (error) {
        this.logger.error({ err: error, matchId: row.id }, 'failed to initialize draft');
      }
    }
  }

  private async resolveDueClaimWindows(): Promise<void> {
    const rows = await this.db
      .selectFrom('match_deck')
      .select(['match_id'])
      .where('status', '=', 'PRESENTED')
      .where('claim_window_ends_at', '<=', new Date())
      .limit(20)
      .execute();
    for (const row of rows) {
      try {
        await this.resolveClaimWindow(row.match_id);
      } catch (error) {
        this.logger.error({ err: error, matchId: row.match_id }, 'claim resolution failed');
      }
    }
  }

  private async settleDueAuctions(): Promise<void> {
    const current = new Date();
    const rows = await this.db
      .selectFrom('auctions')
      .select(['id'])
      .where('state', '=', 'OPEN')
      .where((eb) => eb.or([eb('ends_at', '<=', current), eb('max_ends_at', '<=', current)]))
      .limit(20)
      .execute();
    for (const row of rows) {
      try {
        await this.settleAuction(row.id);
      } catch (error) {
        this.logger.error({ err: error, auctionId: row.id }, 'auction settlement failed');
      }
    }
  }

  private async ensureMissingPanels(): Promise<void> {
    const rows = await this.db
      .selectFrom('matches')
      .select(['id'])
      .where('state', 'in', ['CARD_DRAFT', 'READY_FOR_BATTLE'])
      .where((eb) => eb.or([eb('message_id', 'is', null), eb('panel_kind', '!=', 'DRAFT')]))
      .limit(10)
      .execute();
    for (const row of rows) {
      try {
        await this.ensurePanel(row.id);
      } catch (error) {
        this.logger.error({ err: error, matchId: row.id }, 'panel recovery failed');
      }
    }
  }

  private async updateTimers(): Promise<void> {
    const cutoff = new Date(Date.now() - this.config.DRAFT_UI_THROTTLE_MS);
    const rows = await this.db
      .selectFrom('matches')
      .select(['id'])
      .where('state', '=', 'CARD_DRAFT')
      .where('panel_kind', '=', 'DRAFT')
      .where('message_id', 'is not', null)
      .where((eb) =>
        eb.or([eb('draft_last_ui_at', 'is', null), eb('draft_last_ui_at', '<', cutoff)]),
      )
      .limit(10)
      .execute();
    for (const row of rows) {
      await this.renderMatch(row.id);
    }

    const completed = await this.db
      .selectFrom('matches')
      .select(['id'])
      .where('state', '=', 'READY_FOR_BATTLE')
      .where('panel_kind', '=', 'DRAFT')
      .where('message_id', 'is not', null)
      .where((eb) =>
        eb.or([
          eb('draft_last_ui_at', 'is', null),
          eb('draft_last_ui_at', '<', eb.ref('draft_completed_at')),
        ]),
      )
      .limit(10)
      .execute();
    for (const row of completed) {
      await this.renderMatch(row.id);
    }
  }
}
