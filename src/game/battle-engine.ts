import type {
  BattleCard,
  BattleInput,
  BattleResult,
  BattleRoundResult,
  BattleTeam,
} from './battle-types.js';
import {
  BATTLE_RULESET_VERSION,
  ROUND_DRAW_POINTS,
  ROUND_PROFILES,
  ROUND_WIN_POINTS,
  TOTAL_BATTLE_ROUNDS,
} from './battle-ruleset.js';
import { narrateRound } from './battle-narrative.js';

function assertCard(card: BattleCard): void {
  if (!Number.isInteger(card.cardId) || card.cardId <= 0) {
    throw new Error('Battle card has an invalid card ID');
  }
  if (!Number.isInteger(card.slot) || card.slot < 1 || card.slot > 5) {
    throw new Error('Battle card has an invalid slot');
  }
  if (typeof card.name !== 'string' || card.name.trim().length === 0) {
    throw new Error('Battle card has an empty name');
  }
  if (typeof card.imageFileId !== 'string' || card.imageFileId.length === 0) {
    throw new Error('Battle card has no media reference');
  }
  for (const [label, value] of [
    ['power', card.power],
    ['stamina', card.stamina],
    ['agility', card.agility],
  ] as const) {
    if (!Number.isInteger(value) || value < 1 || value > 100) {
      throw new Error(`Battle card ${label} must be an integer between 1 and 100`);
    }
  }
}

function validateTeam(team: BattleTeam, label: string): void {
  if (!Number.isSafeInteger(team.userId) || team.userId <= 0) {
    throw new Error(`${label} has an invalid player ID`);
  }
  if (team.cards.length !== 5) {
    throw new Error(`${label} must have exactly five cards`);
  }
  const slots = new Set(team.cards.map((card) => card.slot));
  if (slots.size !== 5 || ![1, 2, 3, 4, 5].every((slot) => slots.has(slot))) {
    throw new Error(`${label} must contain slots 1 through 5`);
  }
  for (const card of team.cards) assertCard(card);
}

function scoreCard(card: BattleCard, profileIndex: number): number {
  const profile = ROUND_PROFILES[profileIndex];
  if (!profile) throw new Error('Battle round profile is missing');
  return (
    card.power * profile.powerWeight +
    card.stamina * profile.staminaWeight +
    card.agility * profile.agilityWeight
  );
}

export function resolveBattle(input: BattleInput): BattleResult {
  if (!Number.isSafeInteger(input.matchId) || input.matchId <= 0) {
    throw new Error('Battle has an invalid match ID');
  }
  validateTeam(input.challenger, 'Challenger');
  validateTeam(input.opponent, 'Opponent');
  if (input.challenger.userId === input.opponent.userId) {
    throw new Error('A player cannot battle themselves');
  }

  const orderedChallenger = [...input.challenger.cards].sort(
    (left, right) => left.slot - right.slot,
  );
  const orderedOpponent = [...input.opponent.cards].sort((left, right) => left.slot - right.slot);
  const allCardIds = [...orderedChallenger, ...orderedOpponent].map((card) => card.cardId);
  if (new Set(allCardIds).size !== 10) {
    throw new Error('Battle cards must contain ten distinct card IDs');
  }

  if (ROUND_PROFILES.length !== TOTAL_BATTLE_ROUNDS) {
    throw new Error('Battle ruleset must define exactly five rounds');
  }

  const rounds: BattleRoundResult[] = [];
  let challengerPoints = 0;
  let opponentPoints = 0;
  let challengerTotalScore = 0;
  let opponentTotalScore = 0;

  for (let index = 0; index < TOTAL_BATTLE_ROUNDS; index += 1) {
    const profile = ROUND_PROFILES[index];
    const challengerCard = orderedChallenger[index];
    const opponentCard = orderedOpponent[index];
    if (!profile || !challengerCard || !opponentCard) {
      throw new Error('Battle lineup is incomplete');
    }

    const challengerScore = scoreCard(challengerCard, index);
    const opponentScore = scoreCard(opponentCard, index);
    let winnerId: number | null = null;
    let roundChallengerPoints = ROUND_DRAW_POINTS;
    let roundOpponentPoints = ROUND_DRAW_POINTS;

    if (challengerScore > opponentScore) {
      winnerId = input.challenger.userId;
      roundChallengerPoints = ROUND_WIN_POINTS;
      roundOpponentPoints = 0;
    } else if (opponentScore > challengerScore) {
      winnerId = input.opponent.userId;
      roundChallengerPoints = 0;
      roundOpponentPoints = ROUND_WIN_POINTS;
    } else if (challengerCard.stamina > opponentCard.stamina) {
      winnerId = input.challenger.userId;
      roundChallengerPoints = ROUND_WIN_POINTS;
      roundOpponentPoints = 0;
    } else if (opponentCard.stamina > challengerCard.stamina) {
      winnerId = input.opponent.userId;
      roundChallengerPoints = 0;
      roundOpponentPoints = ROUND_WIN_POINTS;
    }

    challengerPoints += roundChallengerPoints;
    opponentPoints += roundOpponentPoints;
    challengerTotalScore += challengerScore;
    opponentTotalScore += opponentScore;

    const margin = Math.abs(challengerScore - opponentScore);
    rounds.push({
      round: profile.round,
      profile: profile.profile,
      profileLabel: profile.label,
      profileIcon: profile.icon,
      challengerCard,
      opponentCard,
      challengerScore,
      opponentScore,
      winnerUserId: winnerId,
      challengerPoints: roundChallengerPoints,
      opponentPoints: roundOpponentPoints,
      narrative: narrateRound(
        profile.profile,
        winnerId === input.challenger.userId
          ? challengerCard.name
          : winnerId === input.opponent.userId
            ? opponentCard.name
            : null,
        winnerId === input.challenger.userId
          ? opponentCard.name
          : winnerId === input.opponent.userId
            ? challengerCard.name
            : null,
        margin,
        profile.round,
      ),
    });
  }

  let outcome: BattleResult['outcome'];
  let winnerUserId: number | null = null;
  let loserUserId: number | null = null;
  if (challengerPoints > opponentPoints) {
    outcome = 'challenger_win';
    winnerUserId = input.challenger.userId;
    loserUserId = input.opponent.userId;
  } else if (opponentPoints > challengerPoints) {
    outcome = 'opponent_win';
    winnerUserId = input.opponent.userId;
    loserUserId = input.challenger.userId;
  } else if (challengerTotalScore > opponentTotalScore) {
    outcome = 'challenger_win';
    winnerUserId = input.challenger.userId;
    loserUserId = input.opponent.userId;
  } else if (opponentTotalScore > challengerTotalScore) {
    outcome = 'opponent_win';
    winnerUserId = input.opponent.userId;
    loserUserId = input.challenger.userId;
  } else {
    outcome = 'draw';
  }

  return {
    matchId: input.matchId,
    rulesetVersion: BATTLE_RULESET_VERSION,
    challenger: { userId: input.challenger.userId, cards: orderedChallenger },
    opponent: { userId: input.opponent.userId, cards: orderedOpponent },
    rounds,
    challengerPoints,
    opponentPoints,
    challengerScore: challengerTotalScore,
    opponentScore: opponentTotalScore,
    outcome,
    winnerUserId,
    loserUserId,
  };
}
