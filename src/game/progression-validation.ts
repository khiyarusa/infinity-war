import type { ProgressionState } from './progression.js';

export function validateProgressionState(state: ProgressionState): void {
  const fields: Array<[string, number]> = [
    ['xp', state.xp],
    ['level', state.level],
    ['matchesPlayed', state.matchesPlayed],
    ['wins', state.wins],
    ['losses', state.losses],
    ['draws', state.draws],
    ['currentStreak', state.currentStreak],
    ['bestStreak', state.bestStreak],
  ];
  for (const [label, value] of fields) {
    if (!Number.isSafeInteger(value) || value < 0) {
      throw new Error(`Progression ${label} must be a non-negative safe integer`);
    }
  }
  if (state.level < 1) throw new Error('Progression level must be at least 1');
  if (state.bestStreak < state.currentStreak) {
    throw new Error('Best streak cannot be lower than the current streak');
  }
  if (state.wins + state.losses + state.draws > state.matchesPlayed) {
    throw new Error('Progression record exceeds matches played');
  }
}
