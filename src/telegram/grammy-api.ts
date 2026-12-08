import { Api } from 'grammy';
import type { InlineKeyboardMarkup as GrammyKeyboardMarkup } from 'grammy/types';
import type {
  CaptionOptions,
  ChatMemberInfo,
  InputMediaPhoto,
  MessageOptions,
  SentMessage,
  SentPhotoMessage,
  TelegramApi,
} from './types.js';

export function telegramErrorDescription(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'description' in error) {
    const description = (error as { description?: unknown }).description;
    if (typeof description === 'string') return description;
  }
  return error instanceof Error ? error.message : String(error);
}

function isNotModifiedDescription(description: string): boolean {
  return /message is not modified/i.test(description);
}

function ignorableTelegramDescription(description: string): boolean {
  return /message is not modified|message to edit not found|message can't be edited|MESSAGE_ID_INVALID|query is too old|query ID is invalid/i.test(
    description,
  );
}

function keyboard(markup: MessageOptions['reply_markup'] | CaptionOptions['reply_markup']) {
  return markup as unknown as GrammyKeyboardMarkup | undefined;
}

function markupOption(markup: MessageOptions['reply_markup'] | CaptionOptions['reply_markup']) {
  const value = keyboard(markup);
  return value ? { reply_markup: value } : {};
}

export class GrammyTelegramApi implements TelegramApi {
  private readonly api: Api;

  constructor(token: string, apiRoot?: string) {
    this.api = new Api(token, apiRoot ? { apiRoot } : undefined);
  }

  async sendMessage(
    chatId: number,
    text: string,
    options: MessageOptions = {},
  ): Promise<SentMessage> {
    const message = await this.api.sendMessage(chatId, text, {
      parse_mode: options.parse_mode ?? 'HTML',
      ...markupOption(options.reply_markup),
      ...(options.link_preview_options
        ? { link_preview_options: options.link_preview_options }
        : {}),
      ...(options.disable_notification !== undefined
        ? { disable_notification: options.disable_notification }
        : {}),
      ...(options.message_thread_id !== undefined
        ? { message_thread_id: options.message_thread_id }
        : {}),
    });
    return { message_id: message.message_id };
  }

  async sendPhoto(
    chatId: number,
    photo: string,
    options: CaptionOptions = {},
  ): Promise<SentPhotoMessage> {
    const message = await this.api.sendPhoto(chatId, photo, {
      ...(options.caption ? { caption: options.caption } : {}),
      parse_mode: options.parse_mode ?? 'HTML',
      ...markupOption(options.reply_markup),
      ...(options.message_thread_id !== undefined
        ? { message_thread_id: options.message_thread_id }
        : {}),
    });
    const sizes = message.photo ?? [];
    const largest = sizes.at(-1);
    if (!largest) {
      throw new Error('Telegram returned a photo message without photo sizes');
    }
    return {
      message_id: message.message_id,
      file_id: largest.file_id,
      file_unique_id: largest.file_unique_id,
    };
  }

  async editMessageText(
    chatId: number,
    messageId: number,
    text: string,
    options: MessageOptions = {},
  ): Promise<boolean> {
    try {
      await this.api.editMessageText(chatId, messageId, text, {
        parse_mode: options.parse_mode ?? 'HTML',
        ...markupOption(options.reply_markup),
        ...(options.link_preview_options
          ? { link_preview_options: options.link_preview_options }
          : {}),
      });
      return true;
    } catch (error) {
      if (isNotModifiedDescription(telegramErrorDescription(error))) return false;
      throw error;
    }
  }

  async editMessageCaption(
    chatId: number,
    messageId: number,
    caption: string,
    options: CaptionOptions = {},
  ): Promise<boolean> {
    try {
      await this.api.editMessageCaption(chatId, messageId, {
        caption,
        parse_mode: options.parse_mode ?? 'HTML',
        ...markupOption(options.reply_markup),
      });
      return true;
    } catch (error) {
      if (isNotModifiedDescription(telegramErrorDescription(error))) return false;
      throw error;
    }
  }

  async editMessageMedia(
    chatId: number,
    messageId: number,
    media: InputMediaPhoto,
    options: CaptionOptions = {},
  ): Promise<boolean> {
    try {
      await this.api.editMessageMedia(
        chatId,
        messageId,
        {
          type: 'photo',
          media: media.media,
          ...(media.caption ? { caption: media.caption } : {}),
          parse_mode: media.parse_mode ?? 'HTML',
        },
        {
          ...markupOption(options.reply_markup),
        },
      );
      return true;
    } catch (error) {
      if (isNotModifiedDescription(telegramErrorDescription(error))) return false;
      throw error;
    }
  }

  async answerCallbackQuery(
    callbackQueryId: string,
    text?: string,
    showAlert?: boolean,
  ): Promise<void> {
    try {
      await this.api.answerCallbackQuery(callbackQueryId, {
        ...(text ? { text } : {}),
        ...(showAlert !== undefined ? { show_alert: showAlert } : {}),
      });
    } catch {
      // Callback answers are best-effort: an expired query must never break a game action.
    }
  }

  async getChatMember(chatId: number, userId: number): Promise<ChatMemberInfo> {
    const member = await this.api.getChatMember(chatId, userId);
    const isMember = 'is_member' in member ? member.is_member : undefined;
    return {
      status: member.status,
      is_member: typeof isMember === 'boolean' ? isMember : null,
    };
  }

  async deleteMessage(chatId: number, messageId: number): Promise<boolean> {
    try {
      await this.api.deleteMessage(chatId, messageId);
      return true;
    } catch (error) {
      if (ignorableTelegramDescription(telegramErrorDescription(error))) return false;
      throw error;
    }
  }
}
