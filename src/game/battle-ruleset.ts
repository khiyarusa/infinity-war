export const BATTLE_RULESET_VERSION = 2;

export type CombatProfile = 'balanced' | 'power' | 'stamina' | 'agility' | 'finale';

export interface RoundProfile {
  round: number;
  profile: CombatProfile;
  label: string;
  icon: string;
  powerWeight: number;
  staminaWeight: number;
  agilityWeight: number;
}

export const ROUND_PROFILES: readonly RoundProfile[] = [
  {
    round: 1,
    profile: 'balanced',
    label: 'Balanced',
    icon: '⚖️',
    powerWeight: 35,
    staminaWeight: 30,
    agilityWeight: 35,
  },
  {
    round: 2,
    profile: 'power',
    label: 'Power',
    icon: '⚡',
    powerWeight: 60,
    staminaWeight: 25,
    agilityWeight: 15,
  },
  {
    round: 3,
    profile: 'stamina',
    label: 'Stamina',
    icon: '🛡️',
    powerWeight: 15,
    staminaWeight: 60,
    agilityWeight: 25,
  },
  {
    round: 4,
    profile: 'agility',
    label: 'Agility',
    icon: '🌀',
    powerWeight: 20,
    staminaWeight: 20,
    agilityWeight: 60,
  },
  {
    round: 5,
    profile: 'finale',
    label: 'Finale',
    icon: '🔥',
    powerWeight: 40,
    staminaWeight: 30,
    agilityWeight: 30,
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
