import type { CancelReason, MatchNotifier, MatchView, QueuePlayerView } from '../game/notifier.js';
import type { DraftPanelContent } from '../game/draft-types.js';
import { duelLobbyKeyboard, queueKeyboard } from '../keyboards/player.js';
import type { SentMessage, SentPhotoMessage, TelegramApi } from '../telegram/types.js';
import {
  renderAccepted,
  renderCancelled,
  renderExpired,
  renderLobby,
  renderQueueLeft,
  renderQueueMatched,
  renderQueueStatus,
  renderQuickMatch,
} from './duel.js';

function threadOptions(threadId: number | null | undefined) {
  return threadId === null || threadId === undefined ? {} : { message_thread_id: threadId };
}

export class TelegramMatchNotifier implements MatchNotifier {
  constructor(private readonly api: TelegramApi) {}

  async sendLobby(view: MatchView, threadId?: number | null): Promise<SentMessage> {
    return this.api.sendMessage(view.chatId, renderLobby(view), {
      reply_markup: duelLobbyKeyboard(view.matchId),
      link_preview_options: { is_disabled: true },
      ...threadOptions(threadId),
    });
  }

  async updateAccepted(view: MatchView): Promise<void> {
    const messageId = this.requireMessage(view);
    await this.api.editMessageText(view.chatId, messageId, renderAccepted(view), {
      link_preview_options: { is_disabled: true },
    });
  }

  async updateCancelled(view: MatchView, reason: CancelReason): Promise<void> {
    const messageId = this.requireMessage(view);
    const text = reason === 'expired' ? renderExpired(view) : renderCancelled(view, reason);
    await this.api.editMessageText(view.chatId, messageId, text, {
      link_preview_options: { is_disabled: true },
    });
  }

  async updateExpired(view: MatchView): Promise<void> {
    const messageId = this.requireMessage(view);
    await this.api.editMessageText(view.chatId, messageId, renderExpired(view), {
      link_preview_options: { is_disabled: true },
    });
  }

  async sendQuickMatch(view: MatchView): Promise<SentMessage> {
    return this.api.sendMessage(view.chatId, renderQuickMatch(view), {
      link_preview_options: { is_disabled: true },
      ...threadOptions(view.threadId),
    });
  }

  async sendQueueStatus(
    chatId: number,
    player: QueuePlayerView,
    threadId?: number | null,
  ): Promise<SentMessage> {
    return this.api.sendMessage(chatId, renderQueueStatus(player), {
      reply_markup: queueKeyboard(),
      link_preview_options: { is_disabled: true },
      ...threadOptions(threadId),
    });
  }

  async updateQueueMatched(chatId: number, messageId: number, _matchId: number): Promise<void> {
    await this.api.editMessageText(chatId, messageId, renderQueueMatched(), {
      link_preview_options: { is_disabled: true },
    });
  }

  async updateQueueLeft(chatId: number, messageId: number): Promise<void> {
    await this.api.editMessageText(chatId, messageId, renderQueueLeft(), {
      link_preview_options: { is_disabled: true },
    });
  }

  async sendDraftPanel(content: DraftPanelContent): Promise<SentPhotoMessage> {
    return this.api.sendPhoto(content.chatId, content.imageFileId, {
      caption: content.caption,
      parse_mode: 'HTML',
      ...(content.keyboard ? { reply_markup: content.keyboard } : {}),
      ...threadOptions(content.threadId),
    });
  }

  async editDraftPanelMedia(content: DraftPanelContent & { messageId: number }): Promise<boolean> {
    return this.api.editMessageMedia(
      content.chatId,
      content.messageId,
      {
        type: 'photo',
        media: content.imageFileId,
        caption: content.caption,
        parse_mode: 'HTML',
      },
      content.keyboard ? { reply_markup: content.keyboard } : {},
    );
  }

  async editDraftPanelCaption(
    content: DraftPanelContent & { messageId: number },
  ): Promise<boolean> {
    return this.api.editMessageCaption(content.chatId, content.messageId, content.caption, {
      parse_mode: 'HTML',
      ...(content.keyboard ? { reply_markup: content.keyboard } : {}),
    });
  }

  async deleteMessage(chatId: number, messageId: number): Promise<boolean> {
    return this.api.deleteMessage(chatId, messageId);
  }

  private requireMessage(view: MatchView): number {
    if (view.messageId === null) {
      throw new Error(`Match ${view.matchId} has no Telegram message reference`);
    }
    return view.messageId;
  }
}
