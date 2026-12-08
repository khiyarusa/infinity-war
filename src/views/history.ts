import { BRAND_NAME } from '../brand.js';
import type { BattleReport, BattleReportPlayer } from '../game/battle-report.js';
import type { HistoryEntry, HistoryPage } from '../services/history-service.js';
import { escapeHtml, truncate } from '../shared/html.js';

function dateLabel(value: Date): string {
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(value);
}

function playerName(value: string): string {
  return `<b>${escapeHtml(truncate(value, 30))}</b>`;
}

function isWinner(entry: HistoryEntry, userId: number): boolean {
  if (entry.rawOutcome === 'draw') return false;
  return (entry.rawOutcome === 'challenger_win') === (entry.challengerId === userId);
}

export function renderHistoryList(page: HistoryPage, viewerId: number): string {
  const lines = page.entries.map((entry) => {
    const isChallenger = entry.challengerId === viewerId;
    const opponent = isChallenger ? entry.opponentName : entry.challengerName;
    const points = isChallenger ? entry.challengerPoints : entry.opponentPoints;
    const opponentPoints = isChallenger ? entry.opponentPoints : entry.challengerPoints;
    const ratingChange = isChallenger ? entry.challengerRatingChange : entry.opponentRatingChange;
    const xp = isChallenger ? entry.challengerXp : entry.opponentXp;
    const outcome =
      entry.rawOutcome === 'draw' ? 'DRAW' : isWinner(entry, viewerId) ? 'WIN' : 'LOSS';
    const icon = outcome === 'WIN' ? '🟢' : outcome === 'LOSS' ? '🔴' : '⚪️';
    return [
      `${icon} <b>${outcome}</b> · vs ${playerName(opponent)}`,
      `   ${points}–${opponentPoints} · ${ratingChange >= 0 ? '+' : ''}${ratingChange} rating · +${xp} XP · ${dateLabel(entry.finalizedAt)}`,
    ].join('\n');
  });

  return [
    '📜 <b>MATCH HISTORY</b>',
    `<i>${BRAND_NAME} · Page ${page.page + 1} of ${page.totalPages} · ${page.total} matches</i>`,
    '',
    ...(lines.length > 0 ? lines : ['<i>No completed matches yet.</i>']),
    '',
    '<i>Tap a match to inspect its full result.</i>',
  ].join('\n');
}

function teamLines(player: BattleReportPlayer, crossed: boolean): string[] {
  return player.cards
    .slice()
    .sort((left, right) => left.slot - right.slot)
    .map((card) => {
      const line = `${card.slot}. ${escapeHtml(truncate(card.name, 26))} · ⚡${card.power} 🛡️${card.stamina} 🏃${card.agility}`;
      return crossed ? `<s>${line}</s>` : line;
    });
}

export function renderHistoryDetail(report: BattleReport, viewerId: number): string {
  const viewerIsChallenger = report.challenger.id === viewerId;
  const own = viewerIsChallenger ? report.challenger : report.opponent;
  const rival = viewerIsChallenger ? report.opponent : report.challenger;
  const outcome =
    report.outcome === 'draw' ? 'DRAW' : report.winnerUserId === viewerId ? 'VICTORY' : 'DEFEAT';
  const challengerLost = report.loserUserId === report.challenger.id;
  const opponentLost = report.loserUserId === report.opponent.id;

  const rounds = report.rounds.map((round) => {
    const mark =
      round.winnerUserId === null
        ? '🤝'
        : round.winnerUserId === report.challenger.id
          ? '🔴'
          : '🔵';
    const staminaTie =
      round.winnerUserId !== null && round.challengerScore === round.opponentScore ? ' 🛡️' : '';
    return [
      `R${round.round} ${round.profileIcon} <b>${round.profileLabel}</b> · ${round.challengerScore}–${round.opponentScore} ${mark}${staminaTie}`,
      `   <i>${escapeHtml(truncate(round.narrative, 120))}</i>`,
    ].join('\n');
  });

  return [
    `🏁 <b>MATCH #${report.matchId} · ${outcome}</b>`,
    `<i>${BRAND_NAME} · Ruleset v${report.rulesetVersion} · ${dateLabel(report.finalizedAt)}</i>`,
    '',
    `🔴 ${playerName(report.challenger.name)} — <b>${report.challenger.points} pts</b>`,
    ...teamLines(report.challenger, challengerLost),
    '',
    `🔵 ${playerName(report.opponent.name)} — <b>${report.opponent.points} pts</b>`,
    ...teamLines(report.opponent, opponentLost),
    '',
    `📊 Aggregate: <b>${report.challenger.score} – ${report.opponent.score}</b>`,
    `🏆 ${report.outcome === 'draw' ? 'Official draw' : `Winner: ${playerName(report.winnerUserId === report.challenger.id ? report.challenger.name : report.opponent.name)}`}`,
    '',
    ...rounds,
    '',
    `📈 ${playerName(own.name)}: ${own.ratingChange >= 0 ? '+' : ''}${own.ratingChange} rating (${own.ratingBefore} → ${own.ratingAfter}) · +${own.xpAwarded} XP`,
    `📈 ${playerName(rival.name)}: ${rival.ratingChange >= 0 ? '+' : ''}${rival.ratingChange} rating (${rival.ratingBefore} → ${rival.ratingAfter}) · +${rival.xpAwarded} XP`,
  ].join('\n');
}
