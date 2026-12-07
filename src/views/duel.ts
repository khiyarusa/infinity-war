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
    '<i>Super Nova · Group Arena</i>',
    '',
    `👑 ${name(view.challenger.name)} is looking for a worthy opponent.`,
    '',
    `◆ Budget <b>${SHARDS_PER_MATCH} ${SHARD_SYMBOL}</b>`,
    `🃏 Team limit <b>${TEAM_SIZE} Cards</b>`,
    '⚔️ Winner takes the glory',
    '',
    '<i>Tap ACCEPT CHALLENGE to enter the arena.</i>',
    `<code>Arena #${view.matchId}</code>`,
  ].join('\n');
}

export function renderAccepted(view: MatchView): string {
  return [
    '🔥 <b>DUEL ACCEPTED</b>',
    '<i>Super Nova · Group Arena</i>',
    '',
    `👑 ${name(view.challenger.name)}`,
    '🆚',
    `🥷 ${name(view.opponent?.name ?? 'Opponent')}`,
    '',
    'Both duelists are locked in. No one else can enter this arena.',
    '',
    `◆ <b>${SHARDS_PER_MATCH} ${SHARD_SYMBOL}</b> match budget each`,
    `🃏 <b>${TEAM_SIZE}-card</b> teams`,
    '',
    '<i>The arena will continue in this message.</i>',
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
    '<i>Super Nova · Group Arena</i>',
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
    '<i>Super Nova · Group Arena</i>',
    '',
    `🥷 ${name(view.challenger.name)}`,
    '🆚',
    `🥷 ${name(view.opponent?.name ?? 'Opponent')}`,
    '',
    'Matchmaking paired these duelists automatically.',
    '',
    `◆ <b>${SHARDS_PER_MATCH} ${SHARD_SYMBOL}</b> match budget each`,
    `🃏 <b>${TEAM_SIZE}-card</b> teams`,
    '',
    '<i>The arena will continue in this message.</i>',
    `<code>Arena #${view.matchId}</code>`,
  ].join('\n');
}

export function renderQueueStatus(player: QueuePlayerView): string {
  return [
    '⚡ <b>QUICK MATCH</b>',
    '<i>Super Nova · Matchmaking</i>',
    '',
    `🥷 ${name(player.name)} is searching for a rival in this group.`,
    '',
    `◆ <b>${SHARDS_PER_MATCH} ${SHARD_SYMBOL}</b> · 🃏 <b>${TEAM_SIZE} Cards</b>`,
    '',
    '<i>Keep this message — it will update when an opponent appears.</i>',
  ].join('\n');
}

export function renderQueueMatched(): string {
  return [
    '✅ <b>OPPONENT FOUND</b>',
    '<i>Super Nova · Matchmaking</i>',
    '',
    'A quick match has been created below.',
  ].join('\n');
}

export function renderQueueLeft(): string {
  return [
    '✖ <b>QUEUE LEFT</b>',
    '<i>Super Nova · Matchmaking</i>',
    '',
    'You are no longer searching for an opponent.',
  ].join('\n');
}

export function lobbyOptions(view: MatchView) {
  return { reply_markup: duelLobbyKeyboard(view.matchId) };
}

export function queueOptions() {
  return { reply_markup: queueKeyboard() };
}
