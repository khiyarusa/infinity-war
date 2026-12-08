import { BRAND_ICON, BRAND_NAME, BRAND_NAME_UPPER } from '../brand.js';

export const GAME_NAME = BRAND_NAME;
export const GAME_NAME_UPPER = BRAND_NAME_UPPER;
export const GAME_ICON = BRAND_ICON;
export const SHARD_SYMBOL = '◆';
export const SHARDS_PER_MATCH = 50;
export const TEAM_SIZE = 5;
export const CARD_STAT_MIN = 1;
export const CARD_STAT_MAX = 100;

export const CLAIM_WINDOW_SECONDS = 8;
export const AUCTION_INACTIVITY_SECONDS = 8;
export const AUCTION_MAX_SECONDS = 45;
export const DRAFT_TOTAL_CARDS = 10;
export const DRAFT_TEAM_SIZE = 5;
export const AUCTION_BID_INCREMENTS = [1, 5, 10] as const;

export const MATCH_STATES = [
  'WAITING_FOR_OPPONENT',
  'MATCH_ACCEPTED',
  'CARD_DRAFT',
  'READY_FOR_BATTLE',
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
  'CARD_DRAFT',
  'READY_FOR_BATTLE',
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
