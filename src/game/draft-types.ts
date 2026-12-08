import type { InlineKeyboardMarkup } from '../telegram/types.js';

export interface DraftPlayerView {
  id: number;
  name: string;
  username: string | null;
  cardsCount: number;
  balance: number;
}

export interface DraftCardView {
  cardId: number;
  position: number;
  name: string;
  power: number;
  stamina: number;
  agility: number;
  imageFileId: string;
}

export interface DraftAuctionView {
  id: number;
  currentBid: number;
  currentBidderId: number | null;
  firstClaimerId: number | null;
  endsAt: Date;
  maxEndsAt: Date;
  remainingSeconds: number;
}

export interface DraftTeamView {
  player: DraftPlayerView;
  cards: DraftCardView[];
}

export interface DraftView {
  matchId: number;
  chatId: number;
  threadId: number | null;
  messageId: number | null;
  panelKind: string;
  panelPosition: number | null;
  state: string;
  challenger: DraftPlayerView;
  opponent: DraftPlayerView;
  card: DraftCardView | null;
  displayCard: DraftCardView | null;
  auction: DraftAuctionView | null;
  claims: number[];
  remainingSeconds: number | null;
  teams: DraftTeamView[];
}

export interface DraftPanelContent {
  chatId: number;
  threadId: number | null;
  imageFileId: string;
  caption: string;
  keyboard: InlineKeyboardMarkup | undefined;
}
