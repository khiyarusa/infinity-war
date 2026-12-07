import type {
  CancelReason,
  MatchNotifier,
  MatchView,
  QueuePlayerView,
} from '../../src/game/notifier.js';
import type { SentMessage } from '../../src/telegram/types.js';

export interface NotifierCall {
  kind: string;
  view?: MatchView;
  chatId?: number;
  messageId?: number;
  player?: QueuePlayerView;
  reason?: CancelReason;
}

export class FakeMatchNotifier implements MatchNotifier {
  private nextId = 500;
  readonly calls: NotifierCall[] = [];
  failNextLobby = false;
  failNextQuickMatch = false;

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

  reset(): void {
    this.calls.length = 0;
    this.failNextLobby = false;
    this.failNextQuickMatch = false;
  }
}
