import { describe, expect, it } from 'vitest';
import { loadConfig, membershipConfigured, requireBotToken } from '../../src/config/env.js';

const base = {
  NODE_ENV: 'test',
  BOT_TOKEN: '123456789:TEST-TOKEN',
  DB_HOST: '127.0.0.1',
  DB_PORT: '3306',
  DB_USER: 'root',
  DB_PASSWORD: '',
  DB_NAME: 'infinity_war_test',
};

describe('environment configuration', () => {
  it('parses comma-separated admin IDs and numeric Telegram IDs', () => {
    const config = loadConfig({
      ...base,
      OWNER_TELEGRAM_ID: '900000001',
      ADMIN_TELEGRAM_IDS: '900000002, -1001234567890',
    });
    expect(config.OWNER_TELEGRAM_ID).toBe(900000001);
    expect(config.ADMIN_TELEGRAM_IDS).toEqual([900000002, -1001234567890]);
  });

  it('rejects invalid IDs and URLs', () => {
    expect(() => loadConfig({ ...base, OWNER_TELEGRAM_ID: 'owner' })).toThrow();
    expect(() =>
      loadConfig({ ...base, REQUIRED_CHAT_INVITE_URL: 'javascript:alert(1)' }),
    ).toThrow();
  });

  it('allows migrations without BOT_TOKEN but refuses to start the bot', () => {
    const config = loadConfig({ ...base, BOT_TOKEN: '' });
    expect(config.BOT_TOKEN).toBeUndefined();
    expect(() => requireBotToken(config)).toThrow();
  });

  it('treats membership as enabled only with both chat and invite URL', () => {
    const disabled = loadConfig(base);
    expect(membershipConfigured(disabled)).toBe(false);
    const enabled = loadConfig({
      ...base,
      REQUIRED_CHAT_ID: '-100123',
      REQUIRED_CHAT_INVITE_URL: 'https://t.me/+arena',
    });
    expect(membershipConfigured(enabled)).toBe(true);
  });

  it('parses booleans and rate limits safely', () => {
    const config = loadConfig({ ...base, AUTO_MIGRATE: 'yes', RATE_LIMIT_COMMANDS_PER_10S: '9' });
    expect(config.AUTO_MIGRATE).toBe(true);
    expect(config.RATE_LIMIT_COMMANDS_PER_10S).toBe(9);
  });
});
