import { describe, expect, it } from 'vitest';
import {
  allowedTransitions,
  assertTransition,
  canTransition,
} from '../../src/game/state-machine.js';
import { ConflictError } from '../../src/shared/errors.js';

describe('match state machine', () => {
  it('allows the phase-one lobby flow', () => {
    expect(canTransition('WAITING_FOR_OPPONENT', 'MATCH_ACCEPTED')).toBe(true);
    expect(canTransition('WAITING_FOR_OPPONENT', 'CANCELLED')).toBe(true);
    expect(canTransition('WAITING_FOR_OPPONENT', 'EXPIRED')).toBe(true);
    expect(canTransition('MATCH_ACCEPTED', 'PREPARING')).toBe(true);
    expect(canTransition('PREPARING', 'ACTIVE')).toBe(true);
    expect(canTransition('ACTIVE', 'COMPLETED')).toBe(true);
  });

  it('rejects skipping states and terminal transitions', () => {
    expect(canTransition('WAITING_FOR_OPPONENT', 'ACTIVE')).toBe(false);
    expect(canTransition('COMPLETED', 'ACTIVE')).toBe(false);
    expect(canTransition('CANCELLED', 'MATCH_ACCEPTED')).toBe(false);
    expect(() => assertTransition('COMPLETED', 'ACTIVE')).toThrow(ConflictError);
  });

  it('exposes immutable terminal transitions', () => {
    expect(allowedTransitions('COMPLETED')).toHaveLength(0);
    expect(allowedTransitions('EXPIRED')).toHaveLength(0);
  });
});
