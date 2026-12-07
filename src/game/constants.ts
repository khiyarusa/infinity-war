export const GAME_NAME = 'Super Nova';
export const GAME_ICON = '💫';
export const SHARD_SYMBOL = '◆';
export const SHARDS_PER_MATCH = 50;
export const TEAM_SIZE = 5;
export const CARD_STAT_MIN = 1;
export const CARD_STAT_MAX = 100;

export const MATCH_STATES = [
  'WAITING_FOR_OPPONENT',
  'MATCH_ACCEPTED',
  'PREPARING',
  'ACTIVE',
  'COMPLETED',
  'CANCELLED',
  'EXPIRED',
] as const;

export type MatchState = (typeof MATCH_STATES)[number];

export const ACTIVE_MATCH_STATES: ReadonlySet<MatchState> = new Set([
  'WAITING_FOR_OPPONENT',
  'MATCH_ACCEPTED',
  'PREPARING',
  'ACTIVE',
]);

export const TERMINAL_MATCH_STATES: ReadonlySet<MatchState> = new Set([
  'COMPLETED',
  'CANCELLED',
  'EXPIRED',
]);

export function isMatchState(value: string): value is MatchState {
  return (MATCH_STATES as readonly string[]).includes(value);
}
