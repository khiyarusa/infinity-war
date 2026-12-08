import type { SentMessage, SentPhotoMessage } from '../telegram/types.js';
import type { DraftPanelContent } from './draft-types.js';

export interface MatchPlayerView {
  id: number;
  name: string;
  username: string | null;
}

export interface MatchView {
  matchId: number;
  mode: string;
  state: string;
  chatId: number;
  messageId: number | null;
  threadId: number | null;
  challenger: MatchPlayerView;
  opponent: MatchPlayerView | null;
}

export interface QueuePlayerView {
  id: number;
  name: string;
}

export type CancelReason = 'challenger_cancelled' | 'expired';

export interface MatchNotifier {
  sendLobby(view: MatchView, threadId?: number | null): Promise<SentMessage>;
  updateAccepted(view: MatchView): Promise<void>;
  updateCancelled(view: MatchView, reason: CancelReason): Promise<void>;
  updateExpired(view: MatchView): Promise<void>;
  sendQuickMatch(view: MatchView): Promise<SentMessage>;
  sendQueueStatus(
    chatId: number,
    player: QueuePlayerView,
    threadId?: number | null,
  ): Promise<SentMessage>;
  updateQueueMatched(chatId: number, messageId: number, matchId: number): Promise<void>;
  updateQueueLeft(chatId: number, messageId: number): Promise<void>;
  sendDraftPanel(content: DraftPanelContent): Promise<SentPhotoMessage>;
  editDraftPanelMedia(content: DraftPanelContent & { messageId: number }): Promise<boolean>;
  editDraftPanelCaption(content: DraftPanelContent & { messageId: number }): Promise<boolean>;
  deleteMessage(chatId: number, messageId: number): Promise<boolean>;
}
