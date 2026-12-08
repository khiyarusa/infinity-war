export const BATTLE_RULESET_VERSION = 1;

export type CombatProfile = 'balanced' | 'power' | 'speed' | 'agility';

export interface RoundProfile {
  round: number;
  profile: CombatProfile;
  label: string;
  icon: string;
  powerWeight: number;
  speedWeight: number;
  agilityWeight: number;
}

export const ROUND_PROFILES: readonly RoundProfile[] = [
  {
    round: 1,
    profile: 'balanced',
    label: 'Balanced',
    icon: '⚖️',
    powerWeight: 34,
    speedWeight: 33,
    agilityWeight: 33,
  },
  {
    round: 2,
    profile: 'power',
    label: 'Power',
    icon: '⚡',
    powerWeight: 60,
    speedWeight: 20,
    agilityWeight: 20,
  },
  {
    round: 3,
    profile: 'speed',
    label: 'Speed',
    icon: '💨',
    powerWeight: 20,
    speedWeight: 60,
    agilityWeight: 20,
  },
  {
    round: 4,
    profile: 'agility',
    label: 'Agility',
    icon: '🌀',
    powerWeight: 20,
    speedWeight: 20,
    agilityWeight: 60,
  },
  {
    round: 5,
    profile: 'balanced',
    label: 'Balanced',
    icon: '⚖️',
    powerWeight: 34,
    speedWeight: 33,
    agilityWeight: 33,
  },
] as const;

export const ROUND_WIN_POINTS = 3;
export const ROUND_DRAW_POINTS = 1;
export const TOTAL_BATTLE_ROUNDS = 5;

export const XP_REWARDS = {
  victory: 100,
  defeat: 40,
  draw: 60,
} as const;

export const PROGRESSION_RULESET_VERSION = 1;
export const STARTING_RATING = 1000;
export const RATING_FLOOR = 100;
export const RATING_K_FACTOR = 32;
