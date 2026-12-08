export const upStatements: string[] = [
  'ALTER TABLE `cards` DROP CHECK `chk_cards_speed`',
  'ALTER TABLE `cards` RENAME COLUMN `speed` TO `stamina`',
  'ALTER TABLE `cards` ADD CONSTRAINT `chk_cards_stamina` CHECK (`stamina` BETWEEN 1 AND 100)',

  'ALTER TABLE `match_deck` DROP CHECK `chk_deck_stats`',
  'ALTER TABLE `match_deck` RENAME COLUMN `speed` TO `stamina`',
  'ALTER TABLE `match_deck` ADD CONSTRAINT `chk_deck_stats` CHECK (`power` BETWEEN 1 AND 100 AND `stamina` BETWEEN 1 AND 100 AND `agility` BETWEEN 1 AND 100)',

  'ALTER TABLE `card_upload_sessions` DROP CHECK `chk_upload_step`',
  "UPDATE `card_upload_sessions` SET `step` = 'stamina' WHERE `step` = 'speed'",
  'ALTER TABLE `card_upload_sessions` RENAME COLUMN `speed` TO `stamina`',
  "ALTER TABLE `card_upload_sessions` ADD CONSTRAINT `chk_upload_step` CHECK (`step` IN ('name', 'power', 'stamina', 'agility', 'confirm'))",

  'ALTER TABLE `battle_rounds` DROP CHECK `chk_battle_round_profile`',
  'ALTER TABLE `battle_rounds` DROP CHECK `chk_battle_round_stats`',
  "UPDATE `battle_rounds` SET `profile` = 'stamina' WHERE `profile` = 'speed'",
  'ALTER TABLE `battle_rounds` RENAME COLUMN `challenger_speed` TO `challenger_stamina`',
  'ALTER TABLE `battle_rounds` RENAME COLUMN `opponent_speed` TO `opponent_stamina`',
  "ALTER TABLE `battle_rounds` ADD CONSTRAINT `chk_battle_round_profile` CHECK (`profile` IN ('balanced', 'power', 'stamina', 'agility', 'finale'))",
  'ALTER TABLE `battle_rounds` ADD CONSTRAINT `chk_battle_round_stats` CHECK (`challenger_power` BETWEEN 1 AND 100 AND `challenger_stamina` BETWEEN 1 AND 100 AND `challenger_agility` BETWEEN 1 AND 100 AND `opponent_power` BETWEEN 1 AND 100 AND `opponent_stamina` BETWEEN 1 AND 100 AND `opponent_agility` BETWEEN 1 AND 100)',
];

export const downStatements: string[] = [
  'ALTER TABLE `battle_rounds` DROP CHECK `chk_battle_round_profile`',
  'ALTER TABLE `battle_rounds` DROP CHECK `chk_battle_round_stats`',
  "UPDATE `battle_rounds` SET `profile` = 'speed' WHERE `profile` = 'stamina'",
  "UPDATE `battle_rounds` SET `profile` = 'balanced' WHERE `profile` = 'finale'",
  'ALTER TABLE `battle_rounds` RENAME COLUMN `challenger_stamina` TO `challenger_speed`',
  'ALTER TABLE `battle_rounds` RENAME COLUMN `opponent_stamina` TO `opponent_speed`',
  "ALTER TABLE `battle_rounds` ADD CONSTRAINT `chk_battle_round_profile` CHECK (`profile` IN ('balanced', 'power', 'speed', 'agility'))",
  'ALTER TABLE `battle_rounds` ADD CONSTRAINT `chk_battle_round_stats` CHECK (`challenger_power` BETWEEN 1 AND 100 AND `challenger_speed` BETWEEN 1 AND 100 AND `challenger_agility` BETWEEN 1 AND 100 AND `opponent_power` BETWEEN 1 AND 100 AND `opponent_speed` BETWEEN 1 AND 100 AND `opponent_agility` BETWEEN 1 AND 100)',

  'ALTER TABLE `card_upload_sessions` DROP CHECK `chk_upload_step`',
  "UPDATE `card_upload_sessions` SET `step` = 'speed' WHERE `step` = 'stamina'",
  'ALTER TABLE `card_upload_sessions` RENAME COLUMN `stamina` TO `speed`',
  "ALTER TABLE `card_upload_sessions` ADD CONSTRAINT `chk_upload_step` CHECK (`step` IN ('name', 'power', 'speed', 'agility', 'confirm'))",

  'ALTER TABLE `match_deck` DROP CHECK `chk_deck_stats`',
  'ALTER TABLE `match_deck` RENAME COLUMN `stamina` TO `speed`',
  'ALTER TABLE `match_deck` ADD CONSTRAINT `chk_deck_stats` CHECK (`power` BETWEEN 1 AND 100 AND `speed` BETWEEN 1 AND 100 AND `agility` BETWEEN 1 AND 100)',

  'ALTER TABLE `cards` DROP CHECK `chk_cards_stamina`',
  'ALTER TABLE `cards` RENAME COLUMN `stamina` TO `speed`',
  'ALTER TABLE `cards` ADD CONSTRAINT `chk_cards_speed` CHECK (`speed` BETWEEN 1 AND 100)',
];
