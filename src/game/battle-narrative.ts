import type { CombatProfile } from './battle-ruleset.js';

const PROFILE_VERBS: Record<CombatProfile, string> = {
  balanced: 'edges out',
  power: 'overpowers',
  stamina: 'outlasts',
  agility: 'outmaneuvers',
  finale: 'closes out',
};

const DRAW_LINES = [
  'Both cards score the same; the round is level.',
  'Neither card finds a scoring edge.',
  'The scores match exactly and the round is shared.',
  'The exchange produces an exact score tie.',
  'No advantage either way; the round is drawn.',
];

const TIEBREAK_LINES = [
  'The scores are level, and the higher Stamina takes the round.',
  'An exact score tie is settled by the Stamina tie-break.',
  'With combat scores equal, Stamina decides the round.',
];

const DECISIVE_LINES = [
  'The scoring gap is decisive.',
  'There is no realistic comeback in this exchange.',
  'A large score advantage settles the round.',
];

const CLEAR_LINES = [
  'A clear scoring edge takes the round.',
  'The better card controls the exchange.',
  'A comfortable score margin secures the round.',
];

const NARROW_LINES = [
  'The round is decided by a narrow score margin.',
  'Only a small scoring edge separates the cards.',
  'The round comes down to the final points.',
];

/**
 * Deterministic narrative selection. The round number chooses the template;
 * the score margin chooses the intensity. No randomness is involved.
 */
export function narrateRound(
  profile: CombatProfile,
  winnerName: string | null,
  loserName: string | null,
  margin: number,
  roundNumber: number,
): string {
  if (!winnerName || !loserName) {
    return DRAW_LINES[(roundNumber - 1) % DRAW_LINES.length] ?? DRAW_LINES[0]!;
  }

  const verb = PROFILE_VERBS[profile];
  if (margin === 0) {
    const line = TIEBREAK_LINES[(roundNumber - 1) % TIEBREAK_LINES.length] ?? TIEBREAK_LINES[0]!;
    return `${winnerName} matches ${loserName}'s score. ${line}`;
  }
  if (margin >= 2_000) {
    const line = DECISIVE_LINES[(roundNumber - 1) % DECISIVE_LINES.length] ?? DECISIVE_LINES[0]!;
    return `${winnerName} ${verb} ${loserName}. ${line}`;
  }
  if (margin >= 700) {
    const line = CLEAR_LINES[(roundNumber - 1) % CLEAR_LINES.length] ?? CLEAR_LINES[0]!;
    return `${winnerName} ${verb} ${loserName}. ${line}`;
  }
  const line = NARROW_LINES[(roundNumber - 1) % NARROW_LINES.length] ?? NARROW_LINES[0]!;
  return `${winnerName} ${verb} ${loserName}. ${line}`;
}
