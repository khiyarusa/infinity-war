import { sql } from 'kysely';
import type { AppDependencies } from '../../src/app/dependencies.js';
import { createLogger } from '../../src/shared/logger.js';
import { createDatabase, connectionFromUrl, type Database } from '../../src/database/client.js';
import { migrateToLatest } from '../../src/database/migrator.js';
import { loadConfig, type AppConfig } from '../../src/config/env.js';
import { AdminFlowService } from '../../src/services/admin-flow-service.js';
import { BattleService } from '../../src/services/battle-service.js';
import { CardService } from '../../src/services/card-service.js';
import { ConfigService } from '../../src/services/config-service.js';
import { DatabaseResetService } from '../../src/services/database-reset-service.js';
import { DraftService } from '../../src/services/draft-service.js';
import { HistoryService } from '../../src/services/history-service.js';
import { MatchService } from '../../src/services/match-service.js';
import { MatchmakingService } from '../../src/services/matchmaking-service.js';
import { MembershipService } from '../../src/services/membership-service.js';
import { PermissionService } from '../../src/services/permission-service.js';
import { RankingService } from '../../src/services/ranking-service.js';
import { StatsService } from '../../src/services/stats-service.js';
import { UpdateService } from '../../src/services/update-service.js';
import { UploadService } from '../../src/services/upload-service.js';
import { UploaderService } from '../../src/services/uploader-service.js';
import { UserService } from '../../src/services/user-service.js';
import { RateLimiter } from '../../src/bot/rate-limiter.js';
import type { UserRow } from '../../src/database/types.js';
import { waitForDatabase } from './db-wait.js';
import { FakeMatchNotifier } from './fake-notifier.js';
import { FakeTelegramApi } from './fake-telegram-api.js';

export interface TestContext {
  config: AppConfig;
  db: Database;
  api: FakeTelegramApi;
  notifier: FakeMatchNotifier;
  deps: AppDependencies;
  resetData(): Promise<void>;
  close(): Promise<void>;
}

export function hasTestDatabase(): boolean {
  return Boolean(process.env.TEST_DATABASE_URL);
}

const MUTABLE_TABLES = [
  'admin_flows',
  'telegram_updates',
  'bot_config',
  'admin_actions',
  'xp_transactions',
  'player_rating_history',
  'battle_rounds',
  'battle_results',
  'auction_bids',
  'match_card_transactions',
  'match_cards',
  'match_claims',
  'match_deck',
  'auctions',
  'match_budgets',
  'match_state_events',
  'player_reservations',
  'match_participants',
  'matchmaking_queue',
  'matches',
  'card_upload_sessions',
  'cards',
  'telegram_chats',
  'user_roles',
  'player_profiles',
  'users',
];

export async function dropAllTables(db: Database): Promise<void> {
  await db.connection().execute(async (connection) => {
    await sql.raw('SET FOREIGN_KEY_CHECKS = 0').execute(connection);
    const result = await sql<{ table_name: string }>`
      SELECT table_name AS table_name
      FROM information_schema.tables
      WHERE table_schema = DATABASE()
    `.execute(connection);
    for (const row of result.rows) {
      if (!row.table_name) continue;
      const table = row.table_name.replaceAll('`', '``');
      await sql.raw(`DROP TABLE IF EXISTS \`${table}\``).execute(connection);
    }
    await sql.raw('SET FOREIGN_KEY_CHECKS = 1').execute(connection);
  });
}

async function truncateMutableTables(db: Database): Promise<void> {
  await db.connection().execute(async (connection) => {
    await sql.raw('SET FOREIGN_KEY_CHECKS = 0').execute(connection);
    for (const table of MUTABLE_TABLES) {
      await sql.raw(`TRUNCATE TABLE \`${table}\``).execute(connection);
    }
    await sql.raw('SET FOREIGN_KEY_CHECKS = 1').execute(connection);
  });
  await db.updateTable('counters').set({ next_value: 1 }).where('name', '=', 'card_id').execute();
}

function testConfig(databaseUrl: string): AppConfig {
  const connection = connectionFromUrl(databaseUrl, 5);
  return loadConfig({
    NODE_ENV: 'test',
    BOT_TOKEN: '123456789:TEST-TOKEN-infinity-war',
    DB_HOST: connection.host,
    DB_PORT: String(connection.port),
    DB_USER: connection.user,
    DB_PASSWORD: connection.password,
    DB_NAME: connection.database,
    DB_POOL_SIZE: '5',
    OWNER_TELEGRAM_ID: '900000001',
    ADMIN_TELEGRAM_IDS: '900000002',
    UPLOAD_GROUP_ID: '-1000000000001',
    DATABASE_CHANNEL_ID: '-1000000000002',
    REQUIRED_CHAT_ID: '-1000000000003',
    REQUIRED_CHAT_INVITE_URL: 'https://t.me/+supernova-test',
    LOG_LEVEL: 'silent',
    HEALTH_PORT: '0',
    DUEL_LOBBY_TTL_SECONDS: '600',
    MATCHMAKER_INTERVAL_MS: '2000',
    MAINTENANCE_INTERVAL_MS: '30000',
  });
}

export async function createTestContext(databaseUrl: string): Promise<TestContext> {
  await waitForDatabase(databaseUrl);
  const config = testConfig(databaseUrl);
  const logger = createLogger('silent');
  const db = createDatabase(connectionFromUrl(databaseUrl, 5));

  await dropAllTables(db);
  await migrateToLatest(db);

  const api = new FakeTelegramApi();
  const notifier = new FakeMatchNotifier();
  const users = new UserService(db);
  const permissions = new PermissionService(db, config, logger);
  const configService = new ConfigService(db, config, logger);
  const reset = new DatabaseResetService(db, permissions, config, api, logger);
  const membership = new MembershipService(api, configService, config, logger);
  const cards = new CardService(db);
  const uploads = new UploadService(db, cards, permissions, configService, api, logger);
  const uploaders = new UploaderService(db, permissions, cards, logger);
  const matches = new MatchService(db, users, notifier, config, logger);
  const draft = new DraftService(db, cards, notifier, config, logger);
  const matchmaking = new MatchmakingService(db, users, matches, draft, notifier, logger);
  const battle = new BattleService(db, notifier, config, logger);
  const ranking = new RankingService(db);
  const history = new HistoryService(db, battle);
  const stats = new StatsService(db);
  const updates = new UpdateService(db);
  const adminFlows = new AdminFlowService(db);
  const rateLimiter = new RateLimiter();

  const deps: AppDependencies = {
    config,
    logger,
    db,
    api,
    users,
    permissions,
    configService,
    reset,
    membership,
    cards,
    uploads,
    uploaders,
    matches,
    draft,
    matchmaking,
    battle,
    ranking,
    history,
    stats,
    updates,
    adminFlows,
    rateLimiter,
  };

  const resetData = async (): Promise<void> => {
    await truncateMutableTables(db);
    api.reset();
    notifier.reset();
    await permissions.syncConfiguredAdmins();
  };

  return {
    config,
    db,
    api,
    notifier,
    deps,
    resetData,
    close: async () => {
      await db.destroy();
    },
  };
}

export async function createUser(
  users: UserService,
  id: number,
  firstName = 'Duelist',
): Promise<UserRow> {
  return users.ensureUser({
    id,
    username: `user_${id}`,
    first_name: firstName,
    last_name: null,
    language_code: 'en',
  });
}

export async function seedCards(ctx: TestContext, count = 12): Promise<void> {
  for (let index = 0; index < count; index += 1) {
    await ctx.db.transaction().execute((trx) =>
      ctx.deps.cards.createCard(trx, {
        name: `Seed Card ${index + 1}`,
        power: 30 + (index % 60),
        stamina: 40 + (index % 50),
        agility: 50 + (index % 40),
        imageFileId: `seed-file-${index + 1}`,
        imageFileUniqueId: `seed-unique-${index + 1}`,
        archivedChatId: -1000000000002,
        archivedMessageId: 10_000 + index,
        uploadedBy: null,
      }),
    );
  }
}
