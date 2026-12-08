import { BRAND_NAME } from '../brand.js';
import { GAME_ICON, SHARDS_PER_MATCH, SHARD_SYMBOL, TEAM_SIZE } from '../game/constants.js';
import type { MatchView, QueuePlayerView } from '../game/notifier.js';
import { duelLobbyKeyboard, queueKeyboard } from '../keyboards/player.js';
import { escapeHtml } from '../shared/html.js';

function name(value: string): string {
  return `<b>${escapeHtml(value)}</b>`;
}

export function renderLobby(view: MatchView): string {
  return [
    `${GAME_ICON} <b>DUEL CHALLENGE</b>`,
    `<i>${BRAND_NAME} · Group Arena</i>`,
    '',
    `${name(view.challenger.name)} is waiting for an opponent.`,
    '',
    `◆ <b>${SHARDS_PER_MATCH} ${SHARD_SYMBOL}</b> each · 🃏 <b>${TEAM_SIZE} Cards</b> · ⚔️ <b>5 Rounds</b>`,
    '',
    '<i>Tap ACCEPT CHALLENGE to enter.</i>',
    `<code>Arena #${view.matchId}</code>`,
  ].join('\n');
}

export function renderAccepted(view: MatchView): string {
  return [
    '🔥 <b>DUEL ACCEPTED</b>',
    `<i>${BRAND_NAME} · Group Arena</i>`,
    '',
    `👑 ${name(view.challenger.name)}`,
    '🆚',
    `🥷 ${name(view.opponent?.name ?? 'Opponent')}`,
    '',
    'Both duelists are locked in.',
    '',
    `◆ <b>${SHARDS_PER_MATCH} ${SHARD_SYMBOL}</b> each · 🃏 <b>${TEAM_SIZE} Cards</b> · ⚔️ <b>5 Rounds</b>`,
    '',
    '<i>The draft begins now.</i>',
    `<code>Arena #${view.matchId}</code>`,
  ].join('\n');
}

export function renderCancelled(
  view: MatchView,
  reason: 'challenger_cancelled' | 'expired',
): string {
  const title =
    reason === 'expired' ? '⌛ <b>CHALLENGE EXPIRED</b>' : '✖ <b>CHALLENGE CANCELLED</b>';
  const detail =
    reason === 'expired'
      ? `${name(view.challenger.name)} did not find an opponent in time.`
      : `${name(view.challenger.name)} closed this challenge.`;
  return [
    title,
    `<i>${BRAND_NAME} · Group Arena</i>`,
    '',
    detail,
    '',
    '<i>The arena is free for a new challenge.</i>',
    `<code>Arena #${view.matchId}</code>`,
  ].join('\n');
}

export function renderExpired(view: MatchView): string {
  return renderCancelled(view, 'expired');
}

export function renderQuickMatch(view: MatchView): string {
  return [
    '⚡ <b>QUICK MATCH FOUND</b>',
    `<i>${BRAND_NAME} · Group Arena</i>`,
    '',
    `🥷 ${name(view.challenger.name)}`,
    '🆚',
    `🥷 ${name(view.opponent?.name ?? 'Opponent')}`,
    '',
    'Matched automatically.',
    '',
    `◆ <b>${SHARDS_PER_MATCH} ${SHARD_SYMBOL}</b> each · 🃏 <b>${TEAM_SIZE} Cards</b> · ⚔️ <b>5 Rounds</b>`,
    '',
    '<i>The draft begins below.</i>',
    `<code>Arena #${view.matchId}</code>`,
  ].join('\n');
}

export function renderQueueStatus(player: QueuePlayerView): string {
  return [
    '⚡ <b>QUICK MATCH</b>',
    `<i>${BRAND_NAME} · Matchmaking</i>`,
    '',
    `Searching for a rival in this group…`,
    '',
    `🥷 ${name(player.name)}`,
    `◆ <b>${SHARDS_PER_MATCH} ${SHARD_SYMBOL}</b> · 🃏 <b>${TEAM_SIZE} Cards</b>`,
    '',
    '<i>This message updates when a match is found.</i>',
  ].join('\n');
}

export function renderQueueMatched(): string {
  return [
    '✅ <b>OPPONENT FOUND</b>',
    `<i>${BRAND_NAME} · Matchmaking</i>`,
    '',
    'A quick match is ready below.',
  ].join('\n');
}

export function renderQueueLeft(): string {
  return [
    '✖ <b>QUEUE LEFT</b>',
    `<i>${BRAND_NAME} · Matchmaking</i>`,
    '',
    'Search cancelled.',
  ].join('\n');
}

export function lobbyOptions(view: MatchView) {
  return { reply_markup: duelLobbyKeyboard(view.matchId) };
}

export function queueOptions() {
  return { reply_markup: queueKeyboard() };
}
