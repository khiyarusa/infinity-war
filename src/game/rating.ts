import { RATING_FLOOR, RATING_K_FACTOR } from './battle-ruleset.js';

export type RatingOutcome = 'challenger_win' | 'opponent_win' | 'draw';

export function expectedScore(ratingA: number, ratingB: number): number {
  assertRating(ratingA);
  assertRating(ratingB);
  return 1 / (1 + Math.pow(10, (ratingB - ratingA) / 400));
}

export function scoreForOutcome(outcome: RatingOutcome): number {
  if (outcome === 'challenger_win') return 1;
  if (outcome === 'opponent_win') return 0;
  return 0.5;
}

export function ratingDelta(ratingA: number, ratingB: number, outcome: RatingOutcome): number {
  const expected = expectedScore(ratingA, ratingB);
  return Math.round(RATING_K_FACTOR * (scoreForOutcome(outcome) - expected));
}

/**
 * The challenger's rounded delta is mirrored to the opponent. A rating floor of
 * 100 is applied to both sides. If the opponent is at the floor, the floor
 * absorbs the remainder, so a very rare floor interaction can produce a
 * non-zero-sum pair of deltas. This behavior is deterministic and audited.
 */
export function applyRatingResult(
  challengerRating: number,
  opponentRating: number,
  outcome: RatingOutcome,
): {
  challengerBefore: number;
  challengerAfter: number;
  challengerChange: number;
  opponentBefore: number;
  opponentAfter: number;
  opponentChange: number;
} {
  assertRating(challengerRating);
  assertRating(opponentRating);
  const rawChange = ratingDelta(challengerRating, opponentRating, outcome);
  const challengerAfter = Math.max(RATING_FLOOR, challengerRating + rawChange);
  const challengerChange = challengerAfter - challengerRating;
  const opponentAfter = Math.max(RATING_FLOOR, opponentRating - challengerChange);
  return {
    challengerBefore: challengerRating,
    challengerAfter,
    challengerChange,
    opponentBefore: opponentRating,
    opponentAfter,
    opponentChange: opponentAfter - opponentRating,
  };
}

function assertRating(rating: number): void {
  if (!Number.isSafeInteger(rating) || rating < RATING_FLOOR) {
    throw new Error(`Rating must be an integer of at least ${RATING_FLOOR}`);
  }
}
