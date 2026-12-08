import type { AppConfig } from '../config/env.js';
import type { Database } from '../database/client.js';
import { RateLimiter } from '../bot/rate-limiter.js';
import { AdminFlowService } from '../services/admin-flow-service.js';
import { BattleService } from '../services/battle-service.js';
import { CardService } from '../services/card-service.js';
import { ConfigService } from '../services/config-service.js';
import { DatabaseResetService } from '../services/database-reset-service.js';
import { DraftService } from '../services/draft-service.js';
import { HistoryService } from '../services/history-service.js';
import { MatchService } from '../services/match-service.js';
import { MatchmakingService } from '../services/matchmaking-service.js';
import { MembershipService } from '../services/membership-service.js';
import { PermissionService } from '../services/permission-service.js';
import { RankingService } from '../services/ranking-service.js';
import { StatsService } from '../services/stats-service.js';
import { UpdateService } from '../services/update-service.js';
import { UploadService } from '../services/upload-service.js';
import { UploaderService } from '../services/uploader-service.js';
import { UserService } from '../services/user-service.js';
import type { Logger } from '../shared/logger.js';
import type { TelegramApi } from '../telegram/types.js';
import { TelegramMatchNotifier } from '../views/notifier.js';

export interface AppDependencies {
  config: AppConfig;
  logger: Logger;
  db: Database;
  api: TelegramApi;
  users: UserService;
  permissions: PermissionService;
  configService: ConfigService;
  reset: DatabaseResetService;
  membership: MembershipService;
  cards: CardService;
  uploads: UploadService;
  uploaders: UploaderService;
  matches: MatchService;
  draft: DraftService;
  matchmaking: MatchmakingService;
  battle: BattleService;
  ranking: RankingService;
  history: HistoryService;
  stats: StatsService;
  updates: UpdateService;
  adminFlows: AdminFlowService;
  rateLimiter: RateLimiter;
}

export function createDependencies(
  config: AppConfig,
  logger: Logger,
  db: Database,
  api: TelegramApi,
): AppDependencies {
  const users = new UserService(db);
  const permissions = new PermissionService(db, config, logger);
  const configService = new ConfigService(db, config, logger);
  const reset = new DatabaseResetService(db, permissions, config, api, logger);
  const membership = new MembershipService(api, configService, config, logger);
  const cards = new CardService(db);
  const uploads = new UploadService(db, cards, permissions, configService, api, logger);
  const uploaders = new UploaderService(db, permissions, cards, logger);
  const notifier = new TelegramMatchNotifier(api);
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

  return {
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
}
