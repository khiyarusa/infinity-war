export const upStatements: string[] = [
  "INSERT IGNORE INTO `permissions` (`code`, `title_fa`) VALUES ('uploaders.manage', 'مدیریت آپلودرها')",
  "INSERT IGNORE INTO `roles` (`code`, `title_fa`) VALUES ('uploader', 'آپلودر')",

  `INSERT IGNORE INTO \`role_permissions\` (\`role_id\`, \`permission_code\`)
    SELECT r.id, 'cards.upload' FROM \`roles\` r WHERE r.code = 'uploader'`,

  `INSERT IGNORE INTO \`role_permissions\` (\`role_id\`, \`permission_code\`)
    SELECT r.id, 'uploaders.manage' FROM \`roles\` r WHERE r.code IN ('owner', 'admin')`,

  'ALTER TABLE `cards` ADD KEY `idx_cards_uploader` (`uploaded_by`, `is_active`, `id`)',
];

export const downStatements: string[] = [
  'ALTER TABLE `cards` DROP FOREIGN KEY `fk_cards_uploader`',
  'ALTER TABLE `cards` DROP INDEX `idx_cards_uploader`',
  'ALTER TABLE `cards` ADD CONSTRAINT `fk_cards_uploader` FOREIGN KEY (`uploaded_by`) REFERENCES `users` (`telegram_id`) ON DELETE SET NULL',
  "DELETE FROM `permissions` WHERE `code` = 'uploaders.manage'",
  "DELETE FROM `roles` WHERE `code` = 'uploader'",
];
