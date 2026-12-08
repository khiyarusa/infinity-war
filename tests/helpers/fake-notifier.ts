import type {
  CancelReason,
  MatchNotifier,
  MatchView,
  QueuePlayerView,
} from '../../src/game/notifier.js';
import type { DraftPanelContent } from '../../src/game/draft-types.js';
import type { SentMessage, SentPhotoMessage } from '../../src/telegram/types.js';

export interface NotifierCall {
  kind: string;
  view?: MatchView;
  chatId?: number;
  messageId?: number;
  player?: QueuePlayerView;
  reason?: CancelReason;
  content?: DraftPanelContent;
}

export class FakeMatchNotifier implements MatchNotifier {
  private nextId = 500;
  readonly calls: NotifierCall[] = [];
  failNextLobby = false;
  failNextQuickMatch = false;
  failNextDraftPanel = false;
  failNextEdit = false;
  failNextMissingEdit = false;

  async sendLobby(view: MatchView): Promise<SentMessage> {
    if (this.failNextLobby) {
      this.failNextLobby = false;
      throw new Error('simulated lobby delivery failure');
    }
    this.calls.push({ kind: 'sendLobby', view });
    return { message_id: ++this.nextId };
  }

  async updateAccepted(view: MatchView): Promise<void> {
    this.calls.push({ kind: 'updateAccepted', view });
  }

  async updateCancelled(view: MatchView, reason: CancelReason): Promise<void> {
    this.calls.push({ kind: 'updateCancelled', view, reason });
  }

  async updateExpired(view: MatchView): Promise<void> {
    this.calls.push({ kind: 'updateExpired', view });
  }

  async sendQuickMatch(view: MatchView): Promise<SentMessage> {
    if (this.failNextQuickMatch) {
      this.failNextQuickMatch = false;
      throw new Error('simulated quick match delivery failure');
    }
    this.calls.push({ kind: 'sendQuickMatch', view });
    return { message_id: ++this.nextId };
  }

  async sendQueueStatus(chatId: number, player: QueuePlayerView): Promise<SentMessage> {
    this.calls.push({ kind: 'sendQueueStatus', chatId, player });
    return { message_id: ++this.nextId };
  }

  async updateQueueMatched(chatId: number, messageId: number): Promise<void> {
    this.calls.push({ kind: 'updateQueueMatched', chatId, messageId });
  }

  async updateQueueLeft(chatId: number, messageId: number): Promise<void> {
    this.calls.push({ kind: 'updateQueueLeft', chatId, messageId });
  }

  async sendDraftPanel(content: DraftPanelContent): Promise<SentPhotoMessage> {
    if (this.failNextDraftPanel) {
      this.failNextDraftPanel = false;
      throw new Error('simulated draft panel delivery failure');
    }
    const messageId = ++this.nextId;
    this.calls.push({ kind: 'sendDraftPanel', chatId: content.chatId, content });
    return {
      message_id: messageId,
      file_id: content.imageFileId,
      file_unique_id: `unique:${content.imageFileId}`,
    };
  }

  async editDraftPanelMedia(content: DraftPanelContent & { messageId: number }): Promise<boolean> {
    if (this.failNextEdit) {
      this.failNextEdit = false;
      throw new Error('simulated draft edit failure');
    }
    this.calls.push({
      kind: 'editDraftPanelMedia',
      chatId: content.chatId,
      messageId: content.messageId,
      content,
    });
    return true;
  }

  async editDraftPanelCaption(
    content: DraftPanelContent & { messageId: number },
  ): Promise<boolean> {
    if (this.failNextMissingEdit) {
      this.failNextMissingEdit = false;
      const error = new Error('message to edit not found');
      Object.assign(error, { description: 'Bad Request: message to edit not found' });
      throw error;
    }
    if (this.failNextEdit) {
      this.failNextEdit = false;
      throw new Error('simulated draft edit failure');
    }
    this.calls.push({
      kind: 'editDraftPanelCaption',
      chatId: content.chatId,
      messageId: content.messageId,
      content,
    });
    return true;
  }

  async deleteMessage(chatId: number, messageId: number): Promise<boolean> {
    this.calls.push({ kind: 'deleteMessage', chatId, messageId });
    return true;
  }

  reset(): void {
    this.calls.length = 0;
    this.failNextLobby = false;
    this.failNextQuickMatch = false;
    this.failNextDraftPanel = false;
    this.failNextEdit = false;
    this.failNextMissingEdit = false;
  }
}
