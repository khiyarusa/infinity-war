import { z } from 'zod';

const emptyToUndefined = (value: unknown): unknown =>
  typeof value === 'string' && value.trim() === '' ? undefined : value;

const telegramId = z
  .string()
  .trim()
  .regex(/^-?\d+$/, 'must be a numeric Telegram ID')
  .refine((value) => Number.isSafeInteger(Number(value)), 'Telegram ID is outside the safe range')
  .transform((value) => Number(value));

const optionalTelegramId = z.preprocess(emptyToUndefined, telegramId.optional());

const httpUrl = z.string().refine((value) => {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
}, 'must be a valid http(s) URL');

const booleanString = z
  .preprocess(emptyToUndefined, z.enum(['true', 'false', '1', '0', 'yes', 'no']).optional())
  .transform((value) => value === 'true' || value === '1' || value === 'yes');

const adminIdList = z
  .preprocess(emptyToUndefined, z.string().optional())
  .transform((value, ctx) => {
    if (value === undefined) return [] as number[];
    const parts = value
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean);
    const ids: number[] = [];
    for (const part of parts) {
      if (!/^-?\d+$/.test(part) || !Number.isSafeInteger(Number(part))) {
        ctx.addIssue({ code: 'custom', message: `invalid admin Telegram ID: ${part}` });
        return z.NEVER;
      }
      ids.push(Number(part));
    }
    return ids;
  });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  BOT_TOKEN: z.preprocess(emptyToUndefined, z.string().min(10).optional()),
  BOT_USERNAME: z.preprocess(
    emptyToUndefined,
    z
      .string()
      .trim()
      .regex(/^@?[A-Za-z0-9_]{5,32}$/, 'must be a valid Telegram username')
      .transform((value) => value.replace(/^@/, ''))
      .optional(),
  ),
  TELEGRAM_API_ROOT: z.preprocess(emptyToUndefined, httpUrl.optional()),

  DATABASE_URL: z.preprocess(emptyToUndefined, z.string().optional()),
  DB_HOST: z.string().default('127.0.0.1'),
  DB_PORT: z.coerce.number().int().min(1).max(65535).default(3306),
  DB_USER: z.string().default('root'),
  DB_PASSWORD: z.string().default(''),
  DB_NAME: z
    .string()
    .regex(/^[a-zA-Z0-9_]+$/)
    .default('infinity_war'),
  DB_POOL_SIZE: z.coerce.number().int().min(1).max(50).default(10),

  OWNER_TELEGRAM_ID: optionalTelegramId,
  ADMIN_TELEGRAM_IDS: adminIdList,
  DATABASE_CHANNEL_ID: optionalTelegramId,
  UPLOAD_GROUP_ID: optionalTelegramId,
  REQUIRED_CHAT_ID: optionalTelegramId,
  REQUIRED_CHAT_INVITE_URL: z.preprocess(emptyToUndefined, httpUrl.optional()),
  SUPPORT_USERNAME: z.preprocess(
    emptyToUndefined,
    z
      .string()
      .trim()
      .regex(/^@?[A-Za-z0-9_]{4,32}$/, 'must be a valid Telegram username')
      .transform((value) => value.replace(/^@/, ''))
      .optional(),
  ),

  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  HEALTH_HOST: z.string().default('127.0.0.1'),
  HEALTH_PORT: z.coerce.number().int().min(0).max(65535).default(3000),
  AUTO_MIGRATE: booleanString,

  DUEL_LOBBY_TTL_SECONDS: z.coerce.number().int().min(60).max(86_400).default(600),
  MATCHMAKER_INTERVAL_MS: z.coerce.number().int().min(500).max(60_000).default(2_000),
  DRAFT_TICK_INTERVAL_MS: z.coerce.number().int().min(250).max(10_000).default(1_000),
  DRAFT_UI_THROTTLE_MS: z.coerce.number().int().min(500).max(10_000).default(3_000),
  BATTLE_TICK_INTERVAL_MS: z.coerce.number().int().min(250).max(10_000).default(1_000),
  BATTLE_INTRO_SECONDS: z.coerce.number().int().min(1).max(30).default(3),
  MAINTENANCE_INTERVAL_MS: z.coerce.number().int().min(5_000).max(3_600_000).default(30_000),
  MEMBERSHIP_CACHE_TTL_SECONDS: z.coerce.number().int().min(0).max(3_600).default(60),
  UPDATE_DEDUPE_RETENTION_DAYS: z.coerce.number().int().min(1).max(90).default(14),

  RATE_LIMIT_COMMANDS_PER_10S: z.coerce.number().int().min(1).max(100).default(6),
  RATE_LIMIT_CALLBACKS_PER_10S: z.coerce.number().int().min(1).max(100).default(12),
});

export type AppConfig = z.infer<typeof envSchema> & {
  isProduction: boolean;
  isTest: boolean;
};

export function loadConfig(source: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join('.') || 'env'}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${details}`);
  }

  const config = parsed.data;
  return {
    ...config,
    isProduction: config.NODE_ENV === 'production',
    isTest: config.NODE_ENV === 'test',
  };
}

export function requireBotToken(config: AppConfig): string {
  if (!config.BOT_TOKEN) {
    throw new Error('BOT_TOKEN is required to start the Telegram bot');
  }
  return config.BOT_TOKEN;
}

export function membershipConfigured(config: AppConfig): boolean {
  return Boolean(config.REQUIRED_CHAT_ID && config.REQUIRED_CHAT_INVITE_URL);
}
