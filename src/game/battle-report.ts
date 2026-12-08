import type { BattleCard } from './battle-types.js';
import type { CombatProfile } from './battle-ruleset.js';

export interface BattleLineupPlayer {
  id: number;
  name: string;
  cards: BattleCard[];
}

export interface BattleLineup {
  matchId: number;
  challenger: BattleLineupPlayer;
  opponent: BattleLineupPlayer;
}

export interface BattleReportPlayer {
  id: number;
  name: string;
  points: number;
  score: number;
  xpAwarded: number;
  ratingBefore: number;
  ratingChange: number;
  ratingAfter: number;
  cards: BattleCard[];
}

export interface BattleReportRound {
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

export interface BattleReport {
  resultId: number;
  matchId: number;
  rulesetVersion: number;
  outcome: 'challenger_win' | 'opponent_win' | 'draw';
  winnerUserId: number | null;
  loserUserId: number | null;
  challenger: BattleReportPlayer;
  opponent: BattleReportPlayer;
  rounds: BattleReportRound[];
  finalizedAt: Date;
}
