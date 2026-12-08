import type { Generated, Selectable } from 'kysely';

export interface UsersTable {
  telegram_id: number;
  username: string | null;
  first_name: string;
  last_name: string | null;
  language_code: string | null;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
  last_seen_at: Generated<Date>;
}

export interface PlayerProfilesTable {
  user_id: number;
  xp: number;
  level: number;
  matches_played: number;
  wins: number;
  losses: number;
  draws: number;
  current_streak: number;
  best_streak: number;
  rating: number;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface RolesTable {
  id: Generated<number>;
  code: string;
  title_fa: string;
  created_at: Generated<Date>;
}

export interface PermissionsTable {
  code: string;
  title_fa: string;
  created_at: Generated<Date>;
}

export interface RolePermissionsTable {
  role_id: number;
  permission_code: string;
  created_at: Generated<Date>;
}

export interface UserRolesTable {
  user_id: number;
  role_id: number;
  granted_by: number | null;
  created_at: Generated<Date>;
}

export interface TelegramChatsTable {
  chat_id: number;
  title: string;
  type: string;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface CountersTable {
  name: string;
  next_value: number;
  updated_at: Generated<Date>;
}

export interface CardsTable {
  id: number;
  name: string;
  normalized_name: string;
  power: number;
  stamina: number;
  agility: number;
  image_file_id: string;
  image_file_unique_id: string;
  archived_chat_id: number;
  archived_message_id: number;
  uploaded_by: number | null;
  is_active: Generated<number>;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface CardUploadSessionsTable {
  id: string;
  admin_id: number;
  upload_chat_id: number;
  source_message_id: number;
  file_id: string;
  file_unique_id: string;
  step: string;
  name: string | null;
  normalized_name: string | null;
  power: number | null;
  stamina: number | null;
  agility: number | null;
  duplicate_card_ids: string | null;
  status: string;
  card_id: number | null;
  wizard_chat_id: number;
  wizard_message_id: number;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface MatchesTable {
  id: Generated<number>;
  chat_id: number;
  mode: string;
  state: string;
  challenger_id: number;
  opponent_id: number | null;
  message_id: number | null;
  message_thread_id: number | null;
  panel_kind: Generated<string>;
  panel_position: number | null;
  draft_position: Generated<number>;
  fallback_user_id: number | null;
  draft_started_at: Date | null;
  draft_completed_at: Date | null;
  battle_started_at: Date | null;
  draft_lock_until: Date | null;
  draft_last_ui_at: Date | null;
  created_by: number;
  version: number;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
  accepted_at: Date | null;
  expires_at: Date;
  completed_at: Date | null;
}

export interface MatchDeckTable {
  id: Generated<number>;
  match_id: number;
  card_id: number;
  position: number;
  name: string;
  power: number;
  stamina: number;
  agility: number;
  image_file_id: string;
  image_file_unique_id: string;
  status: Generated<string>;
  claim_window_ends_at: Date | null;
  presented_at: Date | null;
  awarded_to: number | null;
  award_type: string | null;
  price: Generated<number>;
  awarded_at: Date | null;
  created_at: Generated<Date>;
}

export interface MatchClaimsTable {
  id: Generated<number>;
  match_id: number;
  card_position: number;
  user_id: number;
  created_at: Generated<Date>;
}

export interface MatchParticipantsTable {
  id: Generated<number>;
  match_id: number;
  user_id: number;
  role: string;
  joined_at: Generated<Date>;
}

export interface PlayerReservationsTable {
  user_id: number;
  kind: string;
  match_id: number | null;
  queue_id: number | null;
  created_at: Generated<Date>;
}

export interface MatchmakingQueueTable {
  id: Generated<number>;
  chat_id: number;
  user_id: number;
  message_id: number | null;
  thread_id: number | null;
  created_at: Generated<Date>;
}

export interface MatchStateEventsTable {
  id: Generated<number>;
  match_id: number;
  from_state: string;
  to_state: string;
  actor_id: number | null;
  reason: string;
  created_at: Generated<Date>;
}

export interface MatchBudgetsTable {
  match_id: number;
  user_id: number;
  initial_shards: number;
  remaining_shards: number;
  reserved_shards: number;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface MatchCardsTable {
  id: Generated<number>;
  match_id: number;
  card_id: number;
  card_position: number | null;
  owner_user_id: number | null;
  team_slot: number | null;
  acquisition_type: string | null;
  acquisition_price: number | null;
  auction_id: number | null;
  acquired_at: Date | null;
  created_at: Generated<Date>;
}

export interface AuctionsTable {
  id: Generated<number>;
  match_id: number;
  card_id: number;
  card_position: Generated<number>;
  state: string;
  current_bid: number;
  current_bidder_id: number | null;
  first_claimer_id: number | null;
  winner_id: number | null;
  winning_bid: Generated<number>;
  ends_at: Date | null;
  max_ends_at: Date | null;
  settled_at: Date | null;
  version: number;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface AuctionBidsTable {
  id: Generated<number>;
  auction_id: number;
  user_id: number;
  amount: number;
  created_at: Generated<Date>;
}

export interface MatchCardTransactionsTable {
  id: Generated<number>;
  match_id: number;
  card_id: number;
  card_position: number;
  user_id: number;
  acquisition_type: string;
  price: Generated<number>;
  auction_id: number | null;
  balance_after: number;
  created_at: Generated<Date>;
}

export interface BattleResultsTable {
  id: Generated<number>;
  match_id: number;
  challenger_id: number;
  opponent_id: number;
  ruleset_version: number;
  outcome: string;
  winner_user_id: number | null;
  loser_user_id: number | null;
  challenger_points: number;
  opponent_points: number;
  challenger_score: number;
  opponent_score: number;
  challenger_xp: number;
  opponent_xp: number;
  challenger_rating_before: number;
  challenger_rating_change: number;
  challenger_rating_after: number;
  opponent_rating_before: number;
  opponent_rating_change: number;
  opponent_rating_after: number;
  finalized_at: Generated<Date>;
  ui_rendered_at: Date | null;
  created_at: Generated<Date>;
}

export interface BattleRoundsTable {
  id: Generated<number>;
  battle_result_id: number;
  round_number: number;
  profile: string;
  challenger_card_id: number;
  opponent_card_id: number;
  challenger_name: string;
  opponent_name: string;
  challenger_image_file_id: string;
  opponent_image_file_id: string;
  challenger_power: number;
  challenger_stamina: number;
  challenger_agility: number;
  opponent_power: number;
  opponent_stamina: number;
  opponent_agility: number;
  challenger_score: number;
  opponent_score: number;
  winner_user_id: number | null;
  challenger_points: number;
  opponent_points: number;
  narrative: string;
  created_at: Generated<Date>;
}

export interface PlayerRatingHistoryTable {
  id: Generated<number>;
  match_id: number;
  user_id: number;
  previous_rating: number;
  rating_change: number;
  new_rating: number;
  ruleset_version: number;
  applied_at: Generated<Date>;
}

export interface XpTransactionsTable {
  id: Generated<number>;
  user_id: number;
  amount: number;
  reason: string;
  match_id: number | null;
  balance_after: number;
  created_at: Generated<Date>;
}

export interface AdminActionsTable {
  id: Generated<number>;
  actor_id: number;
  action: string;
  target_type: string | null;
  target_id: string | null;
  details: string | null;
  created_at: Generated<Date>;
}

export interface BotConfigTable {
  config_key: string;
  config_value: string;
  updated_by: number | null;
  updated_at: Generated<Date>;
}

export interface TelegramUpdatesTable {
  update_id: number;
  received_at: Generated<Date>;
}

export interface AdminFlowsTable {
  admin_id: number;
  chat_id: number;
  message_id: number | null;
  flow: string;
  payload: string | null;
  updated_at: Generated<Date>;
}

export interface DB {
  users: UsersTable;
  player_profiles: PlayerProfilesTable;
  roles: RolesTable;
  permissions: PermissionsTable;
  role_permissions: RolePermissionsTable;
  user_roles: UserRolesTable;
  telegram_chats: TelegramChatsTable;
  counters: CountersTable;
  cards: CardsTable;
  card_upload_sessions: CardUploadSessionsTable;
  matches: MatchesTable;
  match_participants: MatchParticipantsTable;
  player_reservations: PlayerReservationsTable;
  matchmaking_queue: MatchmakingQueueTable;
  match_state_events: MatchStateEventsTable;
  match_budgets: MatchBudgetsTable;
  match_deck: MatchDeckTable;
  match_claims: MatchClaimsTable;
  match_cards: MatchCardsTable;
  auctions: AuctionsTable;
  auction_bids: AuctionBidsTable;
  match_card_transactions: MatchCardTransactionsTable;
  battle_results: BattleResultsTable;
  battle_rounds: BattleRoundsTable;
  player_rating_history: PlayerRatingHistoryTable;
  xp_transactions: XpTransactionsTable;
  admin_actions: AdminActionsTable;
  bot_config: BotConfigTable;
  telegram_updates: TelegramUpdatesTable;
  admin_flows: AdminFlowsTable;
}

export type UserRow = Selectable<UsersTable>;
export type ProfileRow = Selectable<PlayerProfilesTable>;
export type CardRow = Selectable<CardsTable>;
export type MatchRow = Selectable<MatchesTable>;
export type MatchDeckRow = Selectable<MatchDeckTable>;
export type AuctionRow = Selectable<AuctionsTable>;
export type MatchCardRow = Selectable<MatchCardsTable>;
export type MatchBudgetRow = Selectable<MatchBudgetsTable>;
export type BattleResultRow = Selectable<BattleResultsTable>;
export type BattleRoundRow = Selectable<BattleRoundsTable>;
export type RatingHistoryRow = Selectable<PlayerRatingHistoryTable>;
export type UploadSessionRow = Selectable<CardUploadSessionsTable>;
export type QueueRow = Selectable<MatchmakingQueueTable>;
