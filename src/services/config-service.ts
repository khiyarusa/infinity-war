import type { AppConfig } from '../config/env.js';
import type { Database } from '../database/client.js';
import type { Logger } from '../shared/logger.js';
import { ValidationError } from '../shared/errors.js';
import { isEditableSettingKey, type EditableSettingKey } from '../shared/settings.js';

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

export interface SettingsOverview {
  upload: UploadSettings;
  membership: MembershipSettings;
  supportUsername: string | null;
}

const EDITABLE_SETTINGS: Record<
  EditableSettingKey,
  { configKey: string; kind: 'chat' | 'url' | 'username' }
> = {
  upload_group: { configKey: CONFIG_KEYS.uploadGroupId, kind: 'chat' },
  archive_channel: { configKey: CONFIG_KEYS.archiveChannelId, kind: 'chat' },
  membership_chat: { configKey: CONFIG_KEYS.membershipChatId, kind: 'chat' },
  membership_invite: { configKey: CONFIG_KEYS.membershipInviteUrl, kind: 'url' },
  support_username: { configKey: CONFIG_KEYS.supportUsername, kind: 'username' },
};

export { isEditableSettingKey };
export type { EditableSettingKey };

export function parseSettingValue(key: EditableSettingKey, rawInput: string): string {
  const value = rawInput.trim();
  switch (EDITABLE_SETTINGS[key].kind) {
    case 'chat': {
      if (!/^-?\d{5,20}$/.test(value) || !Number.isSafeInteger(Number(value))) {
        throw new ValidationError(
          'Invalid Telegram chat ID.',
          'شناسه چت باید یک عدد صحیح تلگرام باشد.',
        );
      }
      if (Number(value) >= 0) {
        throw new ValidationError(
          'Chat ID must be negative.',
          'شناسه گروه یا کانال باید منفی باشد.',
        );
      }
      return value;
    }
    case 'url': {
      let url: URL;
      try {
        url = new URL(value);
      } catch {
        throw new ValidationError('Invalid invite URL.', 'لینک دعوت نامعتبر است.');
      }
      if (url.protocol !== 'https:' && url.protocol !== 'http:') {
        throw new ValidationError(
          'Invite URL must be http(s).',
          'لینک دعوت باید http یا https باشد.',
        );
      }
      return value;
    }
    case 'username': {
      if (!/^@?[A-Za-z0-9_]{4,32}$/.test(value)) {
        throw new ValidationError('Invalid support username.', 'نام‌کاربری پشتیبانی نامعتبر است.');
      }
      return value.replace(/^@/, '');
    }
  }
}

export function describeSettingKey(key: EditableSettingKey): string {
  switch (key) {
    case 'upload_group':
      return 'گروه آپلود';
    case 'archive_channel':
      return 'کانال آرشیو';
    case 'membership_chat':
      return 'چت عضویت اجباری';
    case 'membership_invite':
      return 'لینک دعوت عضویت';
    case 'support_username':
      return 'نام‌کاربری پشتیبانی';
  }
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

  async getSettingsOverview(): Promise<SettingsOverview> {
    const [upload, membership, supportUsername] = await Promise.all([
      this.getUploadSettings(),
      this.getMembershipSettings(),
      this.getSupportUsername(),
    ]);
    return { upload, membership, supportUsername };
  }

  async updateSetting(key: EditableSettingKey, value: string, actorId: number): Promise<void> {
    const normalized = parseSettingValue(key, value);
    await this.db.transaction().execute(async (trx) => {
      await trx
        .insertInto('bot_config')
        .values({
          config_key: EDITABLE_SETTINGS[key].configKey,
          config_value: normalized,
          updated_by: actorId,
        })
        .onDuplicateKeyUpdate({
          config_value: normalized,
          updated_by: actorId,
          updated_at: new Date(),
        })
        .execute();
      await trx
        .insertInto('admin_actions')
        .values({
          actor_id: actorId,
          action: 'settings.update',
          target_type: 'setting',
          target_id: key,
          details: JSON.stringify({ key }),
        })
        .execute();
    });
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
