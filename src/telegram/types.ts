export interface InlineKeyboardButton {
  text: string;
  callback_data?: string;
  url?: string;
}

export interface InlineKeyboardMarkup {
  inline_keyboard: InlineKeyboardButton[][];
}

export interface MessageOptions {
  parse_mode?: 'HTML';
  reply_markup?: InlineKeyboardMarkup;
  link_preview_options?: { is_disabled?: boolean };
  disable_notification?: boolean;
  message_thread_id?: number;
}

export interface CaptionOptions {
  caption?: string;
  parse_mode?: 'HTML';
  reply_markup?: InlineKeyboardMarkup;
  message_thread_id?: number;
}

export interface InputMediaPhoto {
  type: 'photo';
  media: string;
  caption?: string;
  parse_mode?: 'HTML';
}

export interface SentMessage {
  message_id: number;
}

export interface SentPhotoMessage extends SentMessage {
  file_id: string;
  file_unique_id: string;
}

export interface TelegramChat {
  id: number;
  type: string;
  title?: string | null;
}

export interface TelegramUser {
  id: number;
  is_bot: boolean;
  first_name: string;
  last_name: string | null;
  username: string | null;
  language_code: string | null;
}

export interface TelegramMessage {
  message_id: number;
  chat: TelegramChat;
  message_thread_id?: number | null;
  text?: string | null;
  caption?: string | null;
  from?: TelegramUser | null;
  photo?: Array<{ file_id: string; file_unique_id: string }> | null;
  reply_to_message?: TelegramMessage | null;
}

export interface ChatMemberInfo {
  status: string;
  is_member?: boolean | null;
}

export interface TelegramApi {
  sendMessage(chatId: number, text: string, options?: MessageOptions): Promise<SentMessage>;
  sendPhoto(chatId: number, photo: string, options?: CaptionOptions): Promise<SentPhotoMessage>;
  editMessageText(
    chatId: number,
    messageId: number,
    text: string,
    options?: MessageOptions,
  ): Promise<boolean>;
  editMessageCaption(
    chatId: number,
    messageId: number,
    caption: string,
    options?: CaptionOptions,
  ): Promise<boolean>;
  editMessageMedia(
    chatId: number,
    messageId: number,
    media: InputMediaPhoto,
    options?: CaptionOptions,
  ): Promise<boolean>;
  answerCallbackQuery(callbackQueryId: string, text?: string, showAlert?: boolean): Promise<void>;
  getChatMember(chatId: number, userId: number): Promise<ChatMemberInfo>;
  deleteMessage(chatId: number, messageId: number): Promise<boolean>;
}
