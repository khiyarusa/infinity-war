import { describe, expect, it } from 'vitest';
import {
  applyProgression,
  levelFromXp,
  progressBar,
  winRate,
  xpForNextLevel,
} from '../../src/game/progression.js';
import { applyRatingResult, expectedScore, ratingDelta } from '../../src/game/rating.js';
import { XP_REWARDS } from '../../src/game/battle-ruleset.js';

const base = {
  xp: 0,
  level: 1,
  matchesPlayed: 0,
  wins: 0,
  losses: 0,
  draws: 0,
  currentStreak: 0,
  bestStreak: 0,
};

describe('progression rules', () => {
  it('calculates level thresholds exactly', () => {
    expect(xpForNextLevel(1)).toBe(100);
    expect(xpForNextLevel(2)).toBe(150);
    expect(xpForNextLevel(3)).toBe(200);
    expect(levelFromXp(0)).toEqual({ level: 1, xpIntoLevel: 0, xpForNextLevel: 100 });
    expect(levelFromXp(99).level).toBe(1);
    expect(levelFromXp(100).level).toBe(2);
    expect(levelFromXp(249).level).toBe(2);
    expect(levelFromXp(250).level).toBe(3);
    expect(levelFromXp(700).level).toBe(5);
    expect(levelFromXp(700).xpIntoLevel).toBe(0);
  });

  it('awards the configured XP and updates record and streaks', () => {
    const victory = applyProgression(base, 'victory');
    expect(victory.xpAwarded).toBe(XP_REWARDS.victory);
    expect(victory.next).toMatchObject({
      xp: 100,
      level: 2,
      matchesPlayed: 1,
      wins: 1,
      losses: 0,
      draws: 0,
      currentStreak: 1,
      bestStreak: 1,
    });

    const second = applyProgression(victory.next, 'victory');
    expect(second.next.currentStreak).toBe(2);
    expect(second.next.bestStreak).toBe(2);

    const defeat = applyProgression(second.next, 'defeat');
    expect(defeat.xpAwarded).toBe(XP_REWARDS.defeat);
    expect(defeat.next.currentStreak).toBe(0);
    expect(defeat.next.bestStreak).toBe(2);
    expect(defeat.next.losses).toBe(1);

    const draw = applyProgression(defeat.next, 'draw');
    expect(draw.xpAwarded).toBe(XP_REWARDS.draw);
    expect(draw.next.draws).toBe(1);
    expect(draw.next.currentStreak).toBe(0);
  });

  it('supports multiple level-ups in cumulative XP', () => {
    expect(levelFromXp(100 + 150 + 200)).toMatchObject({ level: 4, xpIntoLevel: 0 });
    const jump = applyProgression({ ...base, xp: 690, level: 4 }, 'victory');
    expect(jump.next.xp).toBe(790);
    expect(jump.next.level).toBe(5);
  });

  it('handles zero matches and win rate safely', () => {
    expect(winRate(0, 0)).toBe(0);
    expect(winRate(5, 10)).toBe(50);
    expect(progressBar(0, 100)).toBe('▱▱▱▱▱▱▱▱▱▱');
    expect(progressBar(100, 100)).toBe('▰▰▰▰▰▰▰▰▰▰');
  });

  it('rejects invalid progression states', () => {
    expect(() => applyProgression({ ...base, xp: -1 }, 'victory')).toThrow();
    expect(() => applyProgression({ ...base, level: 0 }, 'victory')).toThrow();
    expect(() => applyProgression({ ...base, wins: 2, matchesPlayed: 1 }, 'victory')).toThrow();
  });
});

describe('elo rating rules', () => {
  it('uses 1000 start, K=32, and symmetric equal-rating changes', () => {
    expect(expectedScore(1000, 1000)).toBe(0.5);
    expect(ratingDelta(1000, 1000, 'challenger_win')).toBe(16);
    expect(ratingDelta(1000, 1000, 'opponent_win')).toBe(-16);
    expect(ratingDelta(1000, 1000, 'draw')).toBe(0);
    expect(applyRatingResult(1000, 1000, 'challenger_win')).toEqual({
      challengerBefore: 1000,
      challengerAfter: 1016,
      challengerChange: 16,
      opponentBefore: 1000,
      opponentAfter: 984,
      opponentChange: -16,
    });
    expect(applyRatingResult(1000, 1000, 'draw')).toMatchObject({
      challengerAfter: 1000,
      opponentAfter: 1000,
    });
  });

  it('rewards upsets and punishes favourites deterministically', () => {
    const upset = applyRatingResult(1000, 1200, 'challenger_win');
    expect(upset.challengerChange).toBe(24);
    expect(upset.opponentChange).toBe(-24);
    const expected = applyRatingResult(1200, 1000, 'challenger_win');
    expect(expected.challengerChange).toBe(8);
    expect(expected.opponentChange).toBe(-8);
  });

  it('enforces the rating floor without producing invalid values', () => {
    const loss = applyRatingResult(100, 1000, 'opponent_win');
    expect(loss.challengerAfter).toBe(100);
    expect(loss.opponentAfter).toBeGreaterThanOrEqual(100);
    const win = applyRatingResult(100, 1000, 'challenger_win');
    expect(win.challengerAfter).toBeGreaterThanOrEqual(100);
    expect(win.opponentAfter).toBeGreaterThanOrEqual(100);
    expect(win.challengerChange + win.opponentChange).toBeLessThanOrEqual(0);
  });

  it('is deterministic over repeated calculations', () => {
    for (let index = 0; index < 100; index += 1) {
      expect(applyRatingResult(1337, 912, 'challenger_win')).toEqual(
        applyRatingResult(1337, 912, 'challenger_win'),
      );
    }
  });
});
