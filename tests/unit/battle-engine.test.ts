import { describe, expect, it } from 'vitest';
import { resolveBattle } from '../../src/game/battle-engine.js';
import type { BattleCard, BattleInput, BattleTeam } from '../../src/game/battle-types.js';
import { BATTLE_RULESET_VERSION, ROUND_PROFILES } from '../../src/game/battle-ruleset.js';

function card(
  id: number,
  slot: number,
  power: number,
  stamina: number,
  agility: number,
): BattleCard {
  return {
    cardId: id,
    name: `Card ${id}`,
    power,
    stamina,
    agility,
    imageFileId: `file-${id}`,
    slot,
  };
}

function team(userId: number, cards: BattleCard[]): BattleTeam {
  return { userId, cards };
}

function input(challenger: BattleCard[], opponent: BattleCard[]): BattleInput {
  return {
    matchId: 42,
    challenger: team(1, challenger),
    opponent: team(2, opponent),
  };
}

describe('deterministic battle engine', () => {
  it('uses the fixed five-round profiles', () => {
    expect(ROUND_PROFILES.map((profile) => profile.profile)).toEqual([
      'balanced',
      'power',
      'stamina',
      'agility',
      'finale',
    ]);
    expect(ROUND_PROFILES).toHaveLength(5);
  });

  it('calculates the exact profile-weighted scores', () => {
    const result = resolveBattle(
      input(
        [
          card(1, 1, 100, 10, 10),
          card(2, 2, 100, 10, 10),
          card(3, 3, 10, 100, 10),
          card(4, 4, 10, 10, 100),
          card(5, 5, 50, 50, 50),
        ],
        [
          card(11, 1, 10, 100, 10),
          card(12, 2, 10, 100, 10),
          card(13, 3, 100, 10, 10),
          card(14, 4, 100, 10, 10),
          card(15, 5, 50, 50, 50),
        ],
      ),
    );
    expect(result.rulesetVersion).toBe(BATTLE_RULESET_VERSION);
    expect(result.rounds[0]?.challengerScore).toBe(100 * 35 + 10 * 30 + 10 * 35);
    expect(result.rounds[0]?.opponentScore).toBe(10 * 35 + 100 * 30 + 10 * 35);
    expect(result.rounds[1]?.challengerScore).toBe(100 * 60 + 10 * 25 + 10 * 15);
    expect(result.rounds[1]?.opponentScore).toBe(10 * 60 + 100 * 25 + 10 * 15);
    expect(result.rounds[2]?.challengerScore).toBe(10 * 15 + 100 * 60 + 10 * 25);
    expect(result.rounds[2]?.opponentScore).toBe(100 * 15 + 10 * 60 + 10 * 25);
    expect(result.rounds[3]?.challengerScore).toBe(10 * 20 + 10 * 20 + 100 * 60);
    expect(result.rounds[3]?.opponentScore).toBe(100 * 20 + 10 * 20 + 10 * 60);
    expect(result.rounds[4]?.challengerScore).toBe(50 * 40 + 50 * 30 + 50 * 30);
  });

  it('uses Stamina as the deterministic tie-break for equal combat scores', () => {
    const challenger = [1, 2, 3, 4, 5].map((slot) => card(slot, slot, 50, 80, 50));
    const opponent = [11, 12, 13, 14, 15].map((id, index) => card(id, index + 1, 75, 20, 50));
    const result = resolveBattle(input(challenger, opponent));
    const powerRound = result.rounds[1];
    expect(powerRound?.challengerScore).toBe(powerRound?.opponentScore);
    expect(powerRound?.winnerUserId).toBe(1);
    expect(powerRound?.challengerPoints).toBe(3);
    expect(powerRound?.narrative).toContain('Stamina');
  });

  it('handles exact draws, aggregate tie-breaks, and decisive points', () => {
    const equalA = [1, 2, 3, 4, 5].map((slot) => card(slot, slot, 50, 50, 50));
    const equalB = [11, 12, 13, 14, 15].map((id, index) => card(id, index + 1, 50, 50, 50));
    const draw = resolveBattle(input(equalA, equalB));
    expect(draw.outcome).toBe('draw');
    expect(draw.challengerPoints).toBe(5);
    expect(draw.opponentPoints).toBe(5);
    expect(draw.challengerScore).toBe(draw.opponentScore);

    // A wins rounds 1/2, B wins rounds 3/4, round 5 is a draw.
    // Points are 7–7; A wins the aggregate tie-break.
    const tiebreak = resolveBattle(
      input(
        [
          card(101, 1, 100, 100, 100),
          card(102, 2, 100, 100, 100),
          card(103, 3, 1, 1, 1),
          card(104, 4, 1, 1, 1),
          card(105, 5, 50, 50, 50),
        ],
        [
          card(201, 1, 1, 1, 1),
          card(202, 2, 1, 1, 1),
          card(203, 3, 40, 40, 40),
          card(204, 4, 40, 40, 40),
          card(205, 5, 50, 50, 50),
        ],
      ),
    );
    expect(tiebreak.challengerPoints).toBe(7);
    expect(tiebreak.opponentPoints).toBe(7);
    expect(tiebreak.challengerScore).toBeGreaterThan(tiebreak.opponentScore);
    expect(tiebreak.outcome).toBe('challenger_win');
    expect(tiebreak.winnerUserId).toBe(1);
    expect(tiebreak.loserUserId).toBe(2);
  });

  it('returns exactly the same structure a thousand times', () => {
    const challenger = [1, 2, 3, 4, 5].map((slot) =>
      card(slot, slot, 60 + slot, 70 + slot, 80 + slot),
    );
    const opponent = [11, 12, 13, 14, 15].map((id, index) =>
      card(id, index + 1, 90 - index, 50 + index, 40 + index),
    );
    const baseline = JSON.stringify(resolveBattle(input(challenger, opponent)));
    for (let index = 0; index < 1_000; index += 1) {
      expect(JSON.stringify(resolveBattle(input(challenger, opponent)))).toBe(baseline);
    }
  });

  it.each([
    ['four cards', () => input([card(1, 1, 50, 50, 50)], [card(2, 1, 50, 50, 50)])],
    [
      'duplicate card IDs',
      () =>
        input(
          [1, 2, 3, 4, 5].map((slot) => card(99, slot, 50, 50, 50)),
          [11, 12, 13, 14, 15].map((id, index) => card(id, index + 1, 50, 50, 50)),
        ),
    ],
    [
      'invalid slot set',
      () =>
        input(
          [0, 1, 2, 3, 4].map((slot) => card(slot + 1, slot, 50, 50, 50)),
          [11, 12, 13, 14, 15].map((id, index) => card(id, index + 1, 50, 50, 50)),
        ),
    ],
    [
      'invalid stat',
      () =>
        input(
          [
            card(1, 1, 101, 50, 50),
            card(2, 2, 50, 50, 50),
            card(3, 3, 50, 50, 50),
            card(4, 4, 50, 50, 50),
            card(5, 5, 50, 50, 50),
          ],
          [11, 12, 13, 14, 15].map((id, index) => card(id, index + 1, 50, 50, 50)),
        ),
    ],
    [
      'missing media',
      () =>
        input(
          [
            { ...card(1, 1, 50, 50, 50), imageFileId: '' },
            card(2, 2, 50, 50, 50),
            card(3, 3, 50, 50, 50),
            card(4, 4, 50, 50, 50),
            card(5, 5, 50, 50, 50),
          ],
          [11, 12, 13, 14, 15].map((id, index) => card(id, index + 1, 50, 50, 50)),
        ),
    ],
  ])('rejects invalid input: %s', (_label, build) => {
    expect(() => resolveBattle(build())).toThrow();
  });

  it('accepts permitted stat boundaries', () => {
    const low = [1, 2, 3, 4, 5].map((slot) => card(slot, slot, 1, 1, 1));
    const high = [11, 12, 13, 14, 15].map((id, index) => card(id, index + 1, 100, 100, 100));
    const result = resolveBattle(input(low, high));
    expect(result.outcome).toBe('opponent_win');
  });
});
