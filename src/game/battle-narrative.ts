import type { CombatProfile } from './battle-ruleset.js';

const PROFILE_VERBS: Record<CombatProfile, string> = {
  balanced: 'edges out',
  power: 'overpowers',
  speed: 'outpaces',
  agility: 'outmaneuvers',
};

const DRAW_LINES = [
  'The two cards cancel each other out in a perfect standoff.',
  'Neither fighter gives an inch; the round ends level.',
  'A mirrored clash leaves no clear advantage.',
  'The exchange ends in a deadlock.',
  'Both cards land with equal force.',
];

const DECISIVE_LINES = [
  'A devastating exchange leaves no doubt.',
  'The arena shakes as the gap opens wide.',
  'One card simply overwhelms the other.',
];

const CLEAR_LINES = [
  'A clear advantage decides the round.',
  'The winning card controls the tempo.',
  'A well-earned edge tips the exchange.',
];

const NARROW_LINES = [
  'A razor-thin margin separates the two cards.',
  'The round is decided in the final beat.',
  'Only the smallest edge makes the difference.',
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
  if (!winnerName || !loserName || margin === 0) {
    return DRAW_LINES[(roundNumber - 1) % DRAW_LINES.length] ?? DRAW_LINES[0]!;
  }

  const verb = PROFILE_VERBS[profile];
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
