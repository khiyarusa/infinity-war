export const upStatements: string[] = [
  `CREATE TABLE \`users\` (
    \`telegram_id\` BIGINT NOT NULL,
    \`username\` VARCHAR(64) NULL,
    \`first_name\` VARCHAR(128) NOT NULL,
    \`last_name\` VARCHAR(128) NULL,
    \`language_code\` VARCHAR(16) NULL,
    \`created_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    \`updated_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    \`last_seen_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (\`telegram_id\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE \`player_profiles\` (
    \`user_id\` BIGINT NOT NULL,
    \`xp\` INT NOT NULL DEFAULT 0,
    \`level\` INT NOT NULL DEFAULT 1,
    \`matches_played\` INT NOT NULL DEFAULT 0,
    \`wins\` INT NOT NULL DEFAULT 0,
    \`losses\` INT NOT NULL DEFAULT 0,
    \`current_streak\` INT NOT NULL DEFAULT 0,
    \`best_streak\` INT NOT NULL DEFAULT 0,
    \`created_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    \`updated_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    PRIMARY KEY (\`user_id\`),
    CONSTRAINT \`fk_profiles_user\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\` (\`telegram_id\`) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE \`roles\` (
    \`id\` SMALLINT UNSIGNED NOT NULL AUTO_INCREMENT,
    \`code\` VARCHAR(32) NOT NULL,
    \`title_fa\` VARCHAR(64) NOT NULL,
    \`created_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (\`id\`),
    UNIQUE KEY \`uq_roles_code\` (\`code\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE \`permissions\` (
    \`code\` VARCHAR(64) NOT NULL,
    \`title_fa\` VARCHAR(128) NOT NULL,
    \`created_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (\`code\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE \`role_permissions\` (
    \`role_id\` SMALLINT UNSIGNED NOT NULL,
    \`permission_code\` VARCHAR(64) NOT NULL,
    \`created_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (\`role_id\`, \`permission_code\`),
    CONSTRAINT \`fk_role_permissions_role\` FOREIGN KEY (\`role_id\`) REFERENCES \`roles\` (\`id\`) ON DELETE CASCADE,
    CONSTRAINT \`fk_role_permissions_permission\` FOREIGN KEY (\`permission_code\`) REFERENCES \`permissions\` (\`code\`) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE \`user_roles\` (
    \`user_id\` BIGINT NOT NULL,
    \`role_id\` SMALLINT UNSIGNED NOT NULL,
    \`granted_by\` BIGINT NULL,
    \`created_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (\`user_id\`, \`role_id\`),
    CONSTRAINT \`fk_user_roles_user\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\` (\`telegram_id\`) ON DELETE CASCADE,
    CONSTRAINT \`fk_user_roles_role\` FOREIGN KEY (\`role_id\`) REFERENCES \`roles\` (\`id\`) ON DELETE CASCADE,
    CONSTRAINT \`fk_user_roles_granted_by\` FOREIGN KEY (\`granted_by\`) REFERENCES \`users\` (\`telegram_id\`) ON DELETE SET NULL,
    KEY \`idx_user_roles_role\` (\`role_id\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE \`telegram_chats\` (
    \`chat_id\` BIGINT NOT NULL,
    \`title\` VARCHAR(255) NOT NULL,
    \`type\` VARCHAR(20) NOT NULL,
    \`created_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    \`updated_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    PRIMARY KEY (\`chat_id\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE \`counters\` (
    \`name\` VARCHAR(50) NOT NULL,
    \`next_value\` BIGINT NOT NULL,
    \`updated_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    PRIMARY KEY (\`name\`),
    CONSTRAINT \`chk_counters_positive\` CHECK (\`next_value\` >= 1)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE \`cards\` (
    \`id\` BIGINT NOT NULL,
    \`name\` VARCHAR(80) NOT NULL,
    \`normalized_name\` VARCHAR(80) NOT NULL,
    \`power\` TINYINT UNSIGNED NOT NULL,
    \`speed\` TINYINT UNSIGNED NOT NULL,
    \`agility\` TINYINT UNSIGNED NOT NULL,
    \`image_file_id\` VARCHAR(512) NOT NULL,
    \`image_file_unique_id\` VARCHAR(255) NOT NULL,
    \`archived_chat_id\` BIGINT NOT NULL,
    \`archived_message_id\` BIGINT NOT NULL,
    \`uploaded_by\` BIGINT NULL,
    \`created_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    \`updated_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    PRIMARY KEY (\`id\`),
    CONSTRAINT \`chk_cards_power\` CHECK (\`power\` BETWEEN 1 AND 100),
    CONSTRAINT \`chk_cards_speed\` CHECK (\`speed\` BETWEEN 1 AND 100),
    CONSTRAINT \`chk_cards_agility\` CHECK (\`agility\` BETWEEN 1 AND 100),
    CONSTRAINT \`fk_cards_uploader\` FOREIGN KEY (\`uploaded_by\`) REFERENCES \`users\` (\`telegram_id\`) ON DELETE SET NULL,
    KEY \`idx_cards_normalized_name\` (\`normalized_name\`),
    KEY \`idx_cards_file_unique\` (\`image_file_unique_id\`),
    KEY \`idx_cards_created\` (\`created_at\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE \`card_upload_sessions\` (
    \`id\` CHAR(36) NOT NULL,
    \`admin_id\` BIGINT NOT NULL,
    \`upload_chat_id\` BIGINT NOT NULL,
    \`source_message_id\` BIGINT NOT NULL,
    \`file_id\` VARCHAR(512) NOT NULL,
    \`file_unique_id\` VARCHAR(255) NOT NULL,
    \`step\` VARCHAR(16) NOT NULL DEFAULT 'name',
    \`name\` VARCHAR(80) NULL,
    \`normalized_name\` VARCHAR(80) NULL,
    \`power\` TINYINT UNSIGNED NULL,
    \`speed\` TINYINT UNSIGNED NULL,
    \`agility\` TINYINT UNSIGNED NULL,
    \`duplicate_card_ids\` TEXT NULL,
    \`status\` VARCHAR(20) NOT NULL DEFAULT 'collecting',
    \`card_id\` BIGINT NULL,
    \`wizard_chat_id\` BIGINT NOT NULL,
    \`wizard_message_id\` BIGINT NOT NULL,
    \`created_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    \`updated_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    PRIMARY KEY (\`id\`),
    UNIQUE KEY \`uq_upload_admin_source\` (\`admin_id\`, \`source_message_id\`),
    KEY \`idx_upload_admin_status\` (\`admin_id\`, \`status\`),
    KEY \`idx_upload_status\` (\`status\`),
    CONSTRAINT \`fk_upload_admin\` FOREIGN KEY (\`admin_id\`) REFERENCES \`users\` (\`telegram_id\`) ON DELETE CASCADE,
    CONSTRAINT \`fk_upload_card\` FOREIGN KEY (\`card_id\`) REFERENCES \`cards\` (\`id\`) ON DELETE SET NULL,
    CONSTRAINT \`chk_upload_step\` CHECK (\`step\` IN ('name', 'power', 'speed', 'agility', 'confirm')),
    CONSTRAINT \`chk_upload_status\` CHECK (\`status\` IN ('collecting', 'awaiting_archive', 'completed', 'failed', 'cancelled'))
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE \`matches\` (
    \`id\` BIGINT NOT NULL AUTO_INCREMENT,
    \`chat_id\` BIGINT NOT NULL,
    \`mode\` VARCHAR(16) NOT NULL,
    \`state\` VARCHAR(32) NOT NULL DEFAULT 'WAITING_FOR_OPPONENT',
    \`challenger_id\` BIGINT NOT NULL,
    \`opponent_id\` BIGINT NULL,
    \`message_id\` BIGINT NULL,
    \`message_thread_id\` BIGINT NULL,
    \`created_by\` BIGINT NOT NULL,
    \`version\` INT UNSIGNED NOT NULL DEFAULT 0,
    \`created_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    \`updated_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    \`accepted_at\` DATETIME(3) NULL,
    \`expires_at\` DATETIME(3) NOT NULL,
    \`completed_at\` DATETIME(3) NULL,
    PRIMARY KEY (\`id\`),
    CONSTRAINT \`chk_matches_mode\` CHECK (\`mode\` IN ('challenge', 'quick')),
    CONSTRAINT \`chk_matches_state\` CHECK (\`state\` IN ('WAITING_FOR_OPPONENT', 'MATCH_ACCEPTED', 'PREPARING', 'ACTIVE', 'COMPLETED', 'CANCELLED', 'EXPIRED')),
    CONSTRAINT \`fk_matches_chat\` FOREIGN KEY (\`chat_id\`) REFERENCES \`telegram_chats\` (\`chat_id\`) ON DELETE CASCADE,
    CONSTRAINT \`fk_matches_challenger\` FOREIGN KEY (\`challenger_id\`) REFERENCES \`users\` (\`telegram_id\`) ON DELETE CASCADE,
    CONSTRAINT \`fk_matches_opponent\` FOREIGN KEY (\`opponent_id\`) REFERENCES \`users\` (\`telegram_id\`) ON DELETE SET NULL,
    CONSTRAINT \`fk_matches_creator\` FOREIGN KEY (\`created_by\`) REFERENCES \`users\` (\`telegram_id\`) ON DELETE CASCADE,
    KEY \`idx_matches_state_expiry\` (\`state\`, \`expires_at\`),
    KEY \`idx_matches_chat_state\` (\`chat_id\`, \`state\`),
    KEY \`idx_matches_challenger\` (\`challenger_id\`),
    KEY \`idx_matches_opponent\` (\`opponent_id\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE \`matchmaking_queue\` (
    \`id\` BIGINT NOT NULL AUTO_INCREMENT,
    \`chat_id\` BIGINT NOT NULL,
    \`user_id\` BIGINT NOT NULL,
    \`message_id\` BIGINT NULL,
    \`thread_id\` BIGINT NULL,
    \`created_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (\`id\`),
    UNIQUE KEY \`uq_queue_user\` (\`user_id\`),
    UNIQUE KEY \`uq_queue_chat_user\` (\`chat_id\`, \`user_id\`),
    CONSTRAINT \`fk_queue_chat\` FOREIGN KEY (\`chat_id\`) REFERENCES \`telegram_chats\` (\`chat_id\`) ON DELETE CASCADE,
    CONSTRAINT \`fk_queue_user\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\` (\`telegram_id\`) ON DELETE CASCADE,
    KEY \`idx_queue_chat_created\` (\`chat_id\`, \`created_at\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE \`match_participants\` (
    \`id\` BIGINT NOT NULL AUTO_INCREMENT,
    \`match_id\` BIGINT NOT NULL,
    \`user_id\` BIGINT NOT NULL,
    \`role\` VARCHAR(16) NOT NULL,
    \`joined_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (\`id\`),
    UNIQUE KEY \`uq_participant_match_user\` (\`match_id\`, \`user_id\`),
    CONSTRAINT \`chk_participant_role\` CHECK (\`role\` IN ('challenger', 'opponent')),
    CONSTRAINT \`fk_participant_match\` FOREIGN KEY (\`match_id\`) REFERENCES \`matches\` (\`id\`) ON DELETE CASCADE,
    CONSTRAINT \`fk_participant_user\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\` (\`telegram_id\`) ON DELETE CASCADE,
    KEY \`idx_participant_user\` (\`user_id\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE \`player_reservations\` (
    \`user_id\` BIGINT NOT NULL,
    \`kind\` VARCHAR(10) NOT NULL,
    \`match_id\` BIGINT NULL,
    \`queue_id\` BIGINT NULL,
    \`created_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (\`user_id\`),
    CONSTRAINT \`chk_reservation_kind\` CHECK (\`kind\` IN ('match', 'queue')),
    CONSTRAINT \`fk_reservation_user\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\` (\`telegram_id\`) ON DELETE CASCADE,
    CONSTRAINT \`fk_reservation_match\` FOREIGN KEY (\`match_id\`) REFERENCES \`matches\` (\`id\`) ON DELETE CASCADE,
    CONSTRAINT \`fk_reservation_queue\` FOREIGN KEY (\`queue_id\`) REFERENCES \`matchmaking_queue\` (\`id\`) ON DELETE CASCADE,
    KEY \`idx_reservation_match\` (\`match_id\`),
    KEY \`idx_reservation_queue\` (\`queue_id\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE \`match_state_events\` (
    \`id\` BIGINT NOT NULL AUTO_INCREMENT,
    \`match_id\` BIGINT NOT NULL,
    \`from_state\` VARCHAR(32) NOT NULL,
    \`to_state\` VARCHAR(32) NOT NULL,
    \`actor_id\` BIGINT NULL,
    \`reason\` VARCHAR(128) NOT NULL,
    \`created_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (\`id\`),
    CONSTRAINT \`fk_state_event_match\` FOREIGN KEY (\`match_id\`) REFERENCES \`matches\` (\`id\`) ON DELETE CASCADE,
    CONSTRAINT \`fk_state_event_actor\` FOREIGN KEY (\`actor_id\`) REFERENCES \`users\` (\`telegram_id\`) ON DELETE SET NULL,
    KEY \`idx_state_event_match\` (\`match_id\`, \`created_at\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE \`match_budgets\` (
    \`match_id\` BIGINT NOT NULL,
    \`user_id\` BIGINT NOT NULL,
    \`initial_shards\` INT NOT NULL DEFAULT 50,
    \`remaining_shards\` INT NOT NULL DEFAULT 50,
    \`reserved_shards\` INT NOT NULL DEFAULT 0,
    \`created_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    \`updated_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    PRIMARY KEY (\`match_id\`, \`user_id\`),
    CONSTRAINT \`chk_budget_values\` CHECK (\`initial_shards\` >= 0 AND \`remaining_shards\` >= 0 AND \`reserved_shards\` >= 0),
    CONSTRAINT \`fk_budget_match\` FOREIGN KEY (\`match_id\`) REFERENCES \`matches\` (\`id\`) ON DELETE CASCADE,
    CONSTRAINT \`fk_budget_user\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\` (\`telegram_id\`) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE \`match_cards\` (
    \`id\` BIGINT NOT NULL AUTO_INCREMENT,
    \`match_id\` BIGINT NOT NULL,
    \`card_id\` BIGINT NOT NULL,
    \`owner_user_id\` BIGINT NULL,
    \`acquisition_type\` VARCHAR(16) NULL,
    \`acquisition_price\` INT NULL,
    \`acquired_at\` DATETIME(3) NULL,
    \`created_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (\`id\`),
    UNIQUE KEY \`uq_match_card\` (\`match_id\`, \`card_id\`),
    CONSTRAINT \`chk_acquisition_type\` CHECK (\`acquisition_type\` IS NULL OR \`acquisition_type\` IN ('claim', 'auction')),
    CONSTRAINT \`fk_match_card_match\` FOREIGN KEY (\`match_id\`) REFERENCES \`matches\` (\`id\`) ON DELETE CASCADE,
    CONSTRAINT \`fk_match_card_card\` FOREIGN KEY (\`card_id\`) REFERENCES \`cards\` (\`id\`) ON DELETE RESTRICT,
    CONSTRAINT \`fk_match_card_owner\` FOREIGN KEY (\`owner_user_id\`) REFERENCES \`users\` (\`telegram_id\`) ON DELETE SET NULL,
    KEY \`idx_match_card_owner\` (\`match_id\`, \`owner_user_id\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE \`auctions\` (
    \`id\` BIGINT NOT NULL AUTO_INCREMENT,
    \`match_id\` BIGINT NOT NULL,
    \`card_id\` BIGINT NOT NULL,
    \`state\` VARCHAR(16) NOT NULL DEFAULT 'OPEN',
    \`current_bid\` INT NOT NULL DEFAULT 0,
    \`current_bidder_id\` BIGINT NULL,
    \`ends_at\` DATETIME(3) NULL,
    \`version\` INT UNSIGNED NOT NULL DEFAULT 0,
    \`created_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    \`updated_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    PRIMARY KEY (\`id\`),
    CONSTRAINT \`chk_auction_state\` CHECK (\`state\` IN ('OPEN', 'SETTLED', 'CANCELLED')),
    CONSTRAINT \`fk_auction_match\` FOREIGN KEY (\`match_id\`) REFERENCES \`matches\` (\`id\`) ON DELETE CASCADE,
    CONSTRAINT \`fk_auction_card\` FOREIGN KEY (\`card_id\`) REFERENCES \`cards\` (\`id\`) ON DELETE RESTRICT,
    CONSTRAINT \`fk_auction_bidder\` FOREIGN KEY (\`current_bidder_id\`) REFERENCES \`users\` (\`telegram_id\`) ON DELETE SET NULL,
    KEY \`idx_auction_match_state\` (\`match_id\`, \`state\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE \`auction_bids\` (
    \`id\` BIGINT NOT NULL AUTO_INCREMENT,
    \`auction_id\` BIGINT NOT NULL,
    \`user_id\` BIGINT NOT NULL,
    \`amount\` INT NOT NULL,
    \`created_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (\`id\`),
    CONSTRAINT \`chk_bid_amount\` CHECK (\`amount\` > 0),
    CONSTRAINT \`fk_bid_auction\` FOREIGN KEY (\`auction_id\`) REFERENCES \`auctions\` (\`id\`) ON DELETE CASCADE,
    CONSTRAINT \`fk_bid_user\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\` (\`telegram_id\`) ON DELETE CASCADE,
    KEY \`idx_bid_auction\` (\`auction_id\`, \`created_at\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE \`xp_transactions\` (
    \`id\` BIGINT NOT NULL AUTO_INCREMENT,
    \`user_id\` BIGINT NOT NULL,
    \`amount\` INT NOT NULL,
    \`reason\` VARCHAR(64) NOT NULL,
    \`match_id\` BIGINT NULL,
    \`balance_after\` INT NOT NULL,
    \`created_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (\`id\`),
    CONSTRAINT \`fk_xp_user\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\` (\`telegram_id\`) ON DELETE CASCADE,
    CONSTRAINT \`fk_xp_match\` FOREIGN KEY (\`match_id\`) REFERENCES \`matches\` (\`id\`) ON DELETE SET NULL,
    KEY \`idx_xp_user\` (\`user_id\`, \`created_at\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE \`admin_actions\` (
    \`id\` BIGINT NOT NULL AUTO_INCREMENT,
    \`actor_id\` BIGINT NOT NULL,
    \`action\` VARCHAR(64) NOT NULL,
    \`target_type\` VARCHAR(32) NULL,
    \`target_id\` VARCHAR(64) NULL,
    \`details\` TEXT NULL,
    \`created_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (\`id\`),
    CONSTRAINT \`fk_admin_action_actor\` FOREIGN KEY (\`actor_id\`) REFERENCES \`users\` (\`telegram_id\`) ON DELETE RESTRICT,
    KEY \`idx_admin_actions_actor\` (\`actor_id\`, \`created_at\`),
    KEY \`idx_admin_actions_created\` (\`created_at\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE \`bot_config\` (
    \`config_key\` VARCHAR(64) NOT NULL,
    \`config_value\` TEXT NOT NULL,
    \`updated_by\` BIGINT NULL,
    \`updated_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    PRIMARY KEY (\`config_key\`),
    CONSTRAINT \`fk_config_updater\` FOREIGN KEY (\`updated_by\`) REFERENCES \`users\` (\`telegram_id\`) ON DELETE SET NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE \`telegram_updates\` (
    \`update_id\` BIGINT NOT NULL,
    \`received_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (\`update_id\`),
    KEY \`idx_updates_received\` (\`received_at\`)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE \`admin_flows\` (
    \`admin_id\` BIGINT NOT NULL,
    \`chat_id\` BIGINT NOT NULL,
    \`message_id\` BIGINT NULL,
    \`flow\` VARCHAR(32) NOT NULL,
    \`payload\` TEXT NULL,
    \`updated_at\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
    PRIMARY KEY (\`admin_id\`),
    CONSTRAINT \`fk_admin_flow_user\` FOREIGN KEY (\`admin_id\`) REFERENCES \`users\` (\`telegram_id\`) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `INSERT INTO \`roles\` (\`code\`, \`title_fa\`) VALUES ('owner', 'مالک'), ('admin', 'مدیر')`,

  `INSERT INTO \`permissions\` (\`code\`, \`title_fa\`) VALUES
    ('admin.panel', 'دسترسی به پنل مدیریت'),
    ('cards.view', 'مشاهده کارت‌ها'),
    ('cards.upload', 'آپلود کارت'),
    ('cards.manage', 'مدیریت کارت‌ها'),
    ('admins.manage', 'مدیریت مدیران'),
    ('stats.view', 'مشاهده آمار'),
    ('logs.view', 'مشاهده گزارش اقدامات'),
    ('settings.manage', 'مدیریت تنظیمات'),
    ('players.manage', 'مدیریت بازیکنان'),
    ('matches.view', 'مشاهده مسابقات')`,

  `INSERT INTO \`role_permissions\` (\`role_id\`, \`permission_code\`)
    SELECT r.id, p.code FROM \`roles\` r CROSS JOIN \`permissions\` p WHERE r.code = 'owner'`,

  `INSERT INTO \`role_permissions\` (\`role_id\`, \`permission_code\`)
    SELECT r.id, p.code FROM \`roles\` r JOIN \`permissions\` p
      ON p.code IN ('admin.panel', 'cards.view', 'cards.upload', 'cards.manage', 'stats.view', 'logs.view')
    WHERE r.code = 'admin'`,

  `INSERT INTO \`counters\` (\`name\`, \`next_value\`) VALUES ('card_id', 1)`,
];

export const downStatements: string[] = [
  'DROP TABLE IF EXISTS `admin_flows`',
  'DROP TABLE IF EXISTS `telegram_updates`',
  'DROP TABLE IF EXISTS `bot_config`',
  'DROP TABLE IF EXISTS `admin_actions`',
  'DROP TABLE IF EXISTS `xp_transactions`',
  'DROP TABLE IF EXISTS `auction_bids`',
  'DROP TABLE IF EXISTS `auctions`',
  'DROP TABLE IF EXISTS `match_cards`',
  'DROP TABLE IF EXISTS `match_budgets`',
  'DROP TABLE IF EXISTS `match_state_events`',
  'DROP TABLE IF EXISTS `player_reservations`',
  'DROP TABLE IF EXISTS `match_participants`',
  'DROP TABLE IF EXISTS `matchmaking_queue`',
  'DROP TABLE IF EXISTS `matches`',
  'DROP TABLE IF EXISTS `card_upload_sessions`',
  'DROP TABLE IF EXISTS `cards`',
  'DROP TABLE IF EXISTS `counters`',
  'DROP TABLE IF EXISTS `telegram_chats`',
  'DROP TABLE IF EXISTS `user_roles`',
  'DROP TABLE IF EXISTS `role_permissions`',
  'DROP TABLE IF EXISTS `permissions`',
  'DROP TABLE IF EXISTS `roles`',
  'DROP TABLE IF EXISTS `player_profiles`',
  'DROP TABLE IF EXISTS `users`',
];
