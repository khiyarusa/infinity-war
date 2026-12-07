import type {
  CaptionOptions,
  ChatMemberInfo,
  InputMediaPhoto,
  MessageOptions,
  SentMessage,
  SentPhotoMessage,
  TelegramApi,
} from '../../src/telegram/types.js';

export interface SentLogEntry {
  chatId: number;
  text: string;
  options: MessageOptions | CaptionOptions;
}

export interface EditLogEntry {
  chatId: number;
  messageId: number;
  text: string;
  caption: boolean;
}

export class FakeTelegramApi implements TelegramApi {
  private nextId = 1000;
  readonly messages: SentLogEntry[] = [];
  readonly photos: Array<SentLogEntry & { fileId: string; fileUniqueId: string }> = [];
  readonly edits: EditLogEntry[] = [];
  readonly answers: Array<{ callbackId: string; text?: string | undefined; alert: boolean }> = [];
  readonly deleted: Array<{ chatId: number; messageId: number }> = [];
  readonly members = new Map<string, string>();
  failNextPhoto = false;
  failNextMessage = false;

  private memberKey(chatId: number, userId: number): string {
    return `${chatId}:${userId}`;
  }

  setMember(chatId: number, userId: number, status: string): void {
    this.members.set(this.memberKey(chatId, userId), status);
  }

  async sendMessage(
    chatId: number,
    text: string,
    options: MessageOptions = {},
  ): Promise<SentMessage> {
    if (this.failNextMessage) {
      this.failNextMessage = false;
      throw new Error('simulated sendMessage failure');
    }
    const messageId = ++this.nextId;
    this.messages.push({ chatId, text, options });
    return { message_id: messageId };
  }

  async sendPhoto(
    chatId: number,
    photo: string,
    options: CaptionOptions = {},
  ): Promise<SentPhotoMessage> {
    if (this.failNextPhoto) {
      this.failNextPhoto = false;
      throw new Error('simulated sendPhoto failure');
    }
    const messageId = ++this.nextId;
    const fileUniqueId = `unique:${photo}`;
    this.photos.push({
      chatId,
      text: options.caption ?? '',
      options,
      fileId: photo,
      fileUniqueId,
    });
    return { message_id: messageId, file_id: photo, file_unique_id: fileUniqueId };
  }

  async editMessageText(
    chatId: number,
    messageId: number,
    text: string,
    _options: MessageOptions = {},
  ): Promise<boolean> {
    this.edits.push({ chatId, messageId, text, caption: false });
    return true;
  }

  async editMessageCaption(
    chatId: number,
    messageId: number,
    caption: string,
    _options: CaptionOptions = {},
  ): Promise<boolean> {
    this.edits.push({ chatId, messageId, text: caption, caption: true });
    return true;
  }

  async editMessageMedia(
    chatId: number,
    messageId: number,
    media: InputMediaPhoto,
    _options: CaptionOptions = {},
  ): Promise<boolean> {
    this.edits.push({ chatId, messageId, text: media.caption ?? '', caption: true });
    return true;
  }

  async answerCallbackQuery(callbackId: string, text?: string, showAlert?: boolean): Promise<void> {
    this.answers.push({ callbackId, text, alert: Boolean(showAlert) });
  }

  async getChatMember(chatId: number, userId: number): Promise<ChatMemberInfo> {
    const status = this.members.get(this.memberKey(chatId, userId)) ?? 'left';
    return {
      status,
      is_member: status === 'restricted' ? true : null,
    };
  }

  async deleteMessage(chatId: number, messageId: number): Promise<boolean> {
    this.deleted.push({ chatId, messageId });
    return true;
  }

  reset(): void {
    this.messages.length = 0;
    this.photos.length = 0;
    this.edits.length = 0;
    this.answers.length = 0;
    this.deleted.length = 0;
    this.members.clear();
    this.failNextPhoto = false;
    this.failNextMessage = false;
  }
}
