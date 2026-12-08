import type { DraftCardView, DraftPlayerView, DraftView } from '../game/draft-types.js';
import {
  AUCTION_MAX_SECONDS,
  DRAFT_TOTAL_CARDS,
  GAME_ICON,
  GAME_NAME_UPPER,
  SHARD_SYMBOL,
} from '../game/constants.js';
import { escapeHtml, truncate } from '../shared/html.js';

function seconds(value: number | null): string {
  return `${Math.max(0, Math.ceil(value ?? 0))}s`;
}

function name(player: Pick<DraftPlayerView, 'name'>): string {
  return `<b>${escapeHtml(truncate(player.name, 40))}</b>`;
}

function cardLine(card: DraftCardView): string {
  return `⚡ <b>${card.power}</b> · 🛡️ <b>${card.stamina}</b> · 🏃 <b>${card.agility}</b>`;
}

function playerHeader(player: DraftPlayerView): string {
  return `🔴 ${name(player)} — <b>${player.cardsCount}/5</b> Cards\n💰 Balance: <b>${player.balance} ${SHARD_SYMBOL}</b>`;
}

function opponentHeader(player: DraftPlayerView): string {
  return `🔵 ${name(player)} — <b>${player.cardsCount}/5</b> Cards\n💰 Balance: <b>${player.balance} ${SHARD_SYMBOL}</b>`;
}

export function renderDraftCaption(view: DraftView): string {
  const card = view.card;
  if (!card) return renderCompleteCaption(view);

  const claimedBy = view.claims
    .map((userId) => (userId === view.challenger.id ? view.challenger.name : view.opponent.name))
    .join(' & ');

  const claimLine =
    view.claims.length === 0
      ? '<i>No claims yet.</i>'
      : view.claims.length === 1
        ? `🔥 Claimed by <b>${escapeHtml(truncate(claimedBy, 40))}</b> · waiting for the rival.`
        : '🔥 Both duelists claimed — auction starting...';

  return [
    `${GAME_ICON} <b>${GAME_NAME_UPPER} — CARD DRAFT</b>`,
    `<i>Arena #${view.matchId} · Card ${card.position + 1} of ${DRAFT_TOTAL_CARDS}</i>`,
    '',
    `🃏 <b>${escapeHtml(card.name)}</b>`,
    cardLine(card),
    '',
    '━━━━━━━━━━━━━━',
    playerHeader(view.challenger),
    '',
    opponentHeader(view.opponent),
    '',
    claimLine,
    `⏳ Claim window: <b>${seconds(view.remainingSeconds)}</b>`,
  ].join('\n');
}

export function renderAuctionCaption(view: DraftView): string {
  const auction = view.auction;
  const card = view.card;
  if (!auction || !card) return renderDraftCaption(view);

  const leader =
    auction.currentBidderId === null
      ? null
      : auction.currentBidderId === view.challenger.id
        ? view.challenger
        : view.opponent;
  const nonLeading = leader === view.challenger ? view.opponent : view.challenger;
  const canCounter = auction.currentBid + 1 <= nonLeading.balance;

  return [
    `${GAME_ICON} <b>CARD AUCTION</b>`,
    `<i>Arena #${view.matchId} · Card ${card.position + 1} of ${DRAFT_TOTAL_CARDS}</i>`,
    '',
    `🃏 <b>${escapeHtml(card.name)}</b>`,
    cardLine(card),
    '',
    '━━━━━━━━━━━━━━',
    playerHeader(view.challenger),
    '',
    opponentHeader(view.opponent),
    '',
    `🏆 Highest bid: <b>${auction.currentBid > 0 ? `${auction.currentBid} ${SHARD_SYMBOL}` : '—'}</b>`,
    `👑 Leading: <b>${leader ? escapeHtml(truncate(leader.name, 40)) : '—'}</b>`,
    `⏳ Time remaining: <b>${seconds(auction.remainingSeconds)}</b> · <i>max ${AUCTION_MAX_SECONDS}s</i>`,
    canCounter
      ? '<i>Only the trailing duelist can counterbid.</i>'
      : '⚠️ <b>No legal counterbid remains. Closing...</b>',
  ].join('\n');
}

export function renderCompleteCaption(view: DraftView): string {
  const team = (player: DraftPlayerView, marker: string): string[] => {
    const teamView = view.teams.find((entry) => entry.player.id === player.id);
    const lines = [
      `${marker} <b>${escapeHtml(truncate(player.name, 40))}</b> — <b>${player.cardsCount}/5</b> · 💰 ${player.balance} ${SHARD_SYMBOL}`,
    ];
    for (const [index, card] of (teamView?.cards ?? []).entries()) {
      lines.push(
        `${index + 1}. <b>${escapeHtml(truncate(card.name, 28))}</b> · ⚡${card.power} 🛡️${card.stamina} 🏃${card.agility}`,
      );
    }
    return lines;
  };

  return [
    `${GAME_ICON} <b>DRAFT COMPLETE</b>`,
    `<i>Arena #${view.matchId} · Both teams are ready</i>`,
    '',
    '━━━━━━━━━━━━━━',
    ...team(view.challenger, '🔴'),
    '',
    ...team(view.opponent, '🔵'),
    '',
    '🏆 <b>THE BATTLE IS NEXT...</b>',
    '<i>Tap BEGIN BATTLE when both duelists are ready.</i>',
  ].join('\n');
}
