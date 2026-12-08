import { ConflictError } from '../shared/errors.js';
import type { MatchState } from './constants.js';

const TRANSITIONS: Record<MatchState, readonly MatchState[]> = {
  WAITING_FOR_OPPONENT: ['MATCH_ACCEPTED', 'CANCELLED', 'EXPIRED'],
  MATCH_ACCEPTED: ['CARD_DRAFT', 'CANCELLED'],
  CARD_DRAFT: ['READY_FOR_BATTLE', 'CANCELLED'],
  READY_FOR_BATTLE: ['ACTIVE', 'CANCELLED'],
  PREPARING: ['ACTIVE', 'CANCELLED'],
  ACTIVE: ['COMPLETED', 'CANCELLED'],
  COMPLETED: [],
  CANCELLED: [],
  EXPIRED: [],
};

export function canTransition(from: MatchState, to: MatchState): boolean {
  return TRANSITIONS[from].includes(to);
}

export function assertTransition(from: MatchState, to: MatchState): void {
  if (!canTransition(from, to)) {
    throw new ConflictError(`Invalid match transition: ${from} -> ${to}`);
  }
}

export function allowedTransitions(from: MatchState): readonly MatchState[] {
  return TRANSITIONS[from];
}
