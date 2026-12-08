import type { CombatProfile } from './battle-ruleset.js';

export interface BattleCard {
  cardId: number;
  name: string;
  power: number;
  stamina: number;
  agility: number;
  imageFileId: string;
  /** Permanent acquisition order inside the match: 1..5. */
  slot: number;
}

export interface BattleTeam {
  userId: number;
  cards: BattleCard[];
}

export interface BattleInput {
  matchId: number;
  challenger: BattleTeam;
  opponent: BattleTeam;
}

export interface BattleRoundResult {
  round: number;
  profile: CombatProfile;
  profileLabel: string;
  profileIcon: string;
  challengerCard: BattleCard;
  opponentCard: BattleCard;
  challengerScore: number;
  opponentScore: number;
  winnerUserId: number | null;
  challengerPoints: number;
  opponentPoints: number;
  narrative: string;
}

export interface BattleResult {
  matchId: number;
  rulesetVersion: number;
  challenger: BattleTeam;
  opponent: BattleTeam;
  rounds: BattleRoundResult[];
  challengerPoints: number;
  opponentPoints: number;
  challengerScore: number;
  opponentScore: number;
  outcome: 'challenger_win' | 'opponent_win' | 'draw';
  winnerUserId: number | null;
  loserUserId: number | null;
}
