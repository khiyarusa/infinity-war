import type { AppConfig } from '../config/env.js';
import type { Database } from '../database/client.js';
import type { Logger } from '../shared/logger.js';

export const CONFIG_KEYS = {
  membershipChatId: 'membership.chat_id',
  membershipInviteUrl: 'membership.invite_url',
  uploadGroupId: 'upload.group_id',
  archiveChannelId: 'archive.channel_id',
  supportUsername: 'support.username',
} as const;

export interface MembershipSettings {
  chatId: number | null;
  inviteUrl: string | null;
  enabled: boolean;
}

export interface UploadSettings {
  groupId: number | null;
  archiveChannelId: number | null;
  enabled: boolean;
}

export class ConfigService {
  constructor(
    private readonly db: Database,
    private readonly config: AppConfig,
    private readonly logger: Logger,
  ) {}

  async get(key: string): Promise<string | null> {
    const row = await this.db
      .selectFrom('bot_config')
      .select('config_value')
      .where('config_key', '=', key)
      .executeTakeFirst();
    return row?.config_value ?? null;
  }

  async set(key: string, value: string, actorId: number | null): Promise<void> {
    await this.db
      .insertInto('bot_config')
      .values({ config_key: key, config_value: value, updated_by: actorId })
      .onDuplicateKeyUpdate({
        config_value: value,
        updated_by: actorId,
        updated_at: new Date(),
      })
      .execute();
  }

  private async storedNumber(key: string): Promise<number | null> {
    const raw = await this.get(key);
    if (!raw || !/^-?\d+$/.test(raw)) return null;
    const value = Number(raw);
    return Number.isSafeInteger(value) ? value : null;
  }

  async getMembershipSettings(): Promise<MembershipSettings> {
    const chatId =
      (await this.storedNumber(CONFIG_KEYS.membershipChatId)) ??
      this.config.REQUIRED_CHAT_ID ??
      null;
    const inviteUrl =
      (await this.get(CONFIG_KEYS.membershipInviteUrl)) ??
      this.config.REQUIRED_CHAT_INVITE_URL ??
      null;
    return {
      chatId,
      inviteUrl,
      enabled: chatId !== null && inviteUrl !== null,
    };
  }

  async getUploadSettings(): Promise<UploadSettings> {
    const groupId =
      (await this.storedNumber(CONFIG_KEYS.uploadGroupId)) ?? this.config.UPLOAD_GROUP_ID ?? null;
    const archiveChannelId =
      (await this.storedNumber(CONFIG_KEYS.archiveChannelId)) ??
      this.config.DATABASE_CHANNEL_ID ??
      null;
    return {
      groupId,
      archiveChannelId,
      enabled: groupId !== null && archiveChannelId !== null,
    };
  }

  async getSupportUsername(): Promise<string | null> {
    return (await this.get(CONFIG_KEYS.supportUsername)) ?? this.config.SUPPORT_USERNAME ?? null;
  }

  async logConfigurationStatus(): Promise<void> {
    const membership = await this.getMembershipSettings();
    if (!membership.enabled) {
      this.logger.warn(
        'mandatory membership is DISABLED: configure REQUIRED_CHAT_ID and REQUIRED_CHAT_INVITE_URL (or bot_config keys) to enable it',
      );
    }
    const upload = await this.getUploadSettings();
    if (!upload.enabled) {
      this.logger.warn(
        'card upload is DISABLED: configure UPLOAD_GROUP_ID and DATABASE_CHANNEL_ID (or bot_config keys) to enable it',
      );
    }
    if (!this.config.OWNER_TELEGRAM_ID) {
      this.logger.error('OWNER_TELEGRAM_ID is not configured; no owner can access the admin panel');
    }
  }
}
