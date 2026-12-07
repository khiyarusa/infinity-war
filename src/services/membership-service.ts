import type { AppConfig } from '../config/env.js';
import type { Logger } from '../shared/logger.js';
import type { TelegramApi } from '../telegram/types.js';
import type { ConfigService, MembershipSettings } from './config-service.js';

export interface MembershipStatus {
  enabled: boolean;
  member: boolean;
  settings: MembershipSettings;
}

interface CacheEntry {
  member: boolean;
  expiresAt: number;
}

export class MembershipService {
  private readonly cache = new Map<number, CacheEntry>();

  constructor(
    private readonly api: TelegramApi,
    private readonly configService: ConfigService,
    private readonly config: AppConfig,
    private readonly logger: Logger,
  ) {}

  async check(userId: number, fresh = false): Promise<MembershipStatus> {
    const settings = await this.configService.getMembershipSettings();
    if (!settings.enabled || settings.chatId === null) {
      return { enabled: false, member: true, settings };
    }

    const now = Date.now();
    const cached = this.cache.get(userId);
    if (!fresh && cached && cached.expiresAt > now) {
      return { enabled: true, member: cached.member, settings };
    }

    let member = false;
    try {
      const result = await this.api.getChatMember(settings.chatId, userId);
      member =
        result.status === 'creator' ||
        result.status === 'administrator' ||
        result.status === 'member' ||
        (result.status === 'restricted' && result.is_member === true);
    } catch (error) {
      this.logger.warn(
        { err: error, userId, chatId: settings.chatId },
        'membership check failed; treating user as not a member',
      );
    }

    this.cache.set(userId, {
      member,
      expiresAt: now + this.config.MEMBERSHIP_CACHE_TTL_SECONDS * 1000,
    });
    return { enabled: true, member, settings };
  }

  invalidate(userId: number): void {
    this.cache.delete(userId);
  }

  clearCache(): void {
    this.cache.clear();
  }
}
