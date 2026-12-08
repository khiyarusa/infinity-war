import { BRAND_NAME } from '../brand.js';
import type { BattleLineup } from '../game/battle-report.js';
import type { BattleReport, BattleReportPlayer } from '../game/battle-report.js';
import { BATTLE_RULESET_VERSION } from '../game/battle-ruleset.js';
import { escapeHtml, truncate } from '../shared/html.js';

function name(value: string): string {
  return `<b>${escapeHtml(truncate(value, 40))}</b>`;
}

function cardName(value: string): string {
  return escapeHtml(truncate(value, 18));
}

function marker(playerId: number | null, report: BattleReport): string {
  if (playerId === null) return '🤝';
  return playerId === report.challenger.id ? '🔴' : '🔵';
}

function teamLines(player: BattleReportPlayer, crossed: boolean): string[] {
  return player.cards
    .slice()
    .sort((left, right) => left.slot - right.slot)
    .map((card) => {
      const line = `${card.slot}. ${cardName(card.name)} · ⚡${card.power} 🛡️${card.stamina} 🏃${card.agility}`;
      return crossed ? `<s>${line}</s>` : line;
    });
}

export function renderBattleIntro(lineup: BattleLineup): string {
  const list = (cards: typeof lineup.challenger.cards): string =>
    cards
      .slice()
      .sort((left, right) => left.slot - right.slot)
      .map((card) => cardName(card.name))
      .join(' · ');
  return [
    '⚔️ <b>BATTLE BEGINS</b>',
    `<i>${BRAND_NAME} · Arena #${lineup.matchId} · Ruleset v${BATTLE_RULESET_VERSION}</i>`,
    '',
    `🔴 ${name(lineup.challenger.name)}  vs  🔵 ${name(lineup.opponent.name)}`,
    '',
    'Five cards. Five rounds. No luck.',
    '',
    '⚖️ Balanced → ⚡ Power → 🛡️ Stamina → 🌀 Agility → 🔥 Finale',
    '',
    `🔴 ${list(lineup.challenger.cards)}`,
    `🔵 ${list(lineup.opponent.cards)}`,
    '',
    '<i>The arena is resolving the clash...</i>',
  ].join('\n');
}

export function renderBattleResult(report: BattleReport): string {
  const winnerName =
    report.winnerUserId === null
      ? 'DRAW'
      : report.winnerUserId === report.challenger.id
        ? report.challenger.name
        : report.opponent.name;

  const roundLines = report.rounds.map((round) => {
    const mark = marker(round.winnerUserId, report);
    const staminaTie =
      round.winnerUserId !== null && round.challengerScore === round.opponentScore ? '🛡️' : '';
    return `R${round.round} ${round.profileIcon} ${round.challengerScore}–${round.opponentScore} ${mark}${staminaTie}`;
  });

  const loserIsChallenger = report.loserUserId === report.challenger.id;
  const loserIsOpponent = report.loserUserId === report.opponent.id;

  return [
    '🏁 <b>BATTLE RESULT</b>',
    `<i>${BRAND_NAME} · Arena #${report.matchId} · Ruleset v${report.rulesetVersion}</i>`,
    '',
    `🏆 ${report.winnerUserId === null ? 'Result: <b>DRAW</b>' : `Winner: <b>${escapeHtml(truncate(winnerName, 40))}</b>`}`,
    `Points: <b>${report.challenger.points} – ${report.opponent.points}</b> · Aggregate: <b>${report.challenger.score} – ${report.opponent.score}</b>`,
    '',
    '⚖️ Balanced · ⚡ Power · 🛡️ Stamina · 🌀 Agility · 🔥 Finale',
    ...roundLines,
    '',
    '🛡️ = equal scores, decided by Stamina',
    '',
    `🔴 ${name(report.challenger.name)} · <b>${report.challenger.points}</b> pts`,
    ...teamLines(report.challenger, loserIsChallenger),
    '',
    `🔵 ${name(report.opponent.name)} · <b>${report.opponent.points}</b> pts`,
    ...teamLines(report.opponent, loserIsOpponent),
    '',
    `📈 🔴 ${report.challenger.ratingChange >= 0 ? '+' : ''}${report.challenger.ratingChange} rating · +${report.challenger.xpAwarded} XP`,
    `📈 🔵 ${report.opponent.ratingChange >= 0 ? '+' : ''}${report.opponent.ratingChange} rating · +${report.opponent.xpAwarded} XP`,
  ].join('\n');
}
