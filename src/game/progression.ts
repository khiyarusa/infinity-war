import { XP_REWARDS } from './battle-ruleset.js';
import { validateProgressionState } from './progression-validation.js';

export interface ProgressionState {
  xp: number;
  level: number;
  matchesPlayed: number;
  wins: number;
  losses: number;
  draws: number;
  currentStreak: number;
  bestStreak: number;
}

export type PlayerMatchOutcome = 'victory' | 'defeat' | 'draw';

export function xpForNextLevel(level: number): number {
  if (!Number.isInteger(level) || level < 1) {
    throw new Error('Level must be a positive integer');
  }
  return 100 + 50 * (level - 1);
}

export function levelFromXp(totalXp: number): {
  level: number;
  xpIntoLevel: number;
  xpForNextLevel: number;
} {
  if (!Number.isSafeInteger(totalXp) || totalXp < 0) {
    throw new Error('XP must be a non-negative safe integer');
  }
  let level = 1;
  let remaining = totalXp;
  while (remaining >= xpForNextLevel(level)) {
    remaining -= xpForNextLevel(level);
    level += 1;
  }
  return { level, xpIntoLevel: remaining, xpForNextLevel: xpForNextLevel(level) };
}

export function xpRewardForOutcome(outcome: PlayerMatchOutcome): number {
  if (outcome === 'victory') return XP_REWARDS.victory;
  if (outcome === 'defeat') return XP_REWARDS.defeat;
  return XP_REWARDS.draw;
}

export function applyProgression(
  state: ProgressionState,
  outcome: PlayerMatchOutcome,
): { next: ProgressionState; xpAwarded: number; levelBefore: number; levelAfter: number } {
  validateProgressionState(state);
  const xpAwarded = xpRewardForOutcome(outcome);
  const totalXp = state.xp + xpAwarded;
  const level = levelFromXp(totalXp).level;

  const wins = state.wins + (outcome === 'victory' ? 1 : 0);
  const losses = state.losses + (outcome === 'defeat' ? 1 : 0);
  const draws = state.draws + (outcome === 'draw' ? 1 : 0);
  const currentStreak = outcome === 'victory' ? state.currentStreak + 1 : 0;

  return {
    next: {
      xp: totalXp,
      level,
      matchesPlayed: state.matchesPlayed + 1,
      wins,
      losses,
      draws,
      currentStreak,
      bestStreak: Math.max(state.bestStreak, currentStreak),
    },
    xpAwarded,
    levelBefore: state.level,
    levelAfter: level,
  };
}

export function winRate(wins: number, matchesPlayed: number): number {
  if (matchesPlayed <= 0) return 0;
  return Math.round((wins / matchesPlayed) * 10_000) / 100;
}

export function progressBar(current: number, total: number, width = 10): string {
  if (total <= 0) return '▱'.repeat(width);
  const filled = Math.max(0, Math.min(width, Math.floor((current / total) * width)));
  return `${'▰'.repeat(filled)}${'▱'.repeat(width - filled)}`;
}
