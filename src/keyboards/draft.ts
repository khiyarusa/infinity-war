import { CallbackData } from '../game/callbacks.js';
import type { DraftView } from '../game/draft-types.js';
import { AUCTION_BID_INCREMENTS, SHARD_SYMBOL } from '../game/constants.js';
import type { InlineKeyboardMarkup } from '../telegram/types.js';

export function draftClaimKeyboard(matchId: number, position: number): InlineKeyboardMarkup {
  return {
    inline_keyboard: [
      [{ text: '🔥 CLAIM CARD', callback_data: CallbackData.draftClaim(matchId, position) }],
    ],
  };
}

export function battleBeginKeyboard(matchId: number): InlineKeyboardMarkup {
  return {
    inline_keyboard: [
      [{ text: '⚔️ BEGIN BATTLE', callback_data: CallbackData.battleStart(matchId) }],
    ],
  };
}

export function auctionKeyboard(view: DraftView): InlineKeyboardMarkup | undefined {
  const auction = view.auction;
  if (!auction) return undefined;

  const nonLeading =
    auction.currentBidderId === view.challenger.id ? view.opponent : view.challenger;
  const leading = auction.currentBidderId !== null;
  const available = leading
    ? nonLeading.balance
    : Math.min(view.challenger.balance, view.opponent.balance);

  const buttons = AUCTION_BID_INCREMENTS.filter(
    (increment) => auction.currentBid + increment <= available,
  ).map((increment) => ({
    text: `+${increment} ${SHARD_SYMBOL}`,
    callback_data: CallbackData.auctionBid(view.matchId, auction.id, increment),
  }));

  if (buttons.length === 0) return undefined;
  return { inline_keyboard: [buttons] };
}
