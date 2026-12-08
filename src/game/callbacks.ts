import { isNumericId } from '../shared/validation.js';
import { isEditableSettingKey, type EditableSettingKey } from '../shared/settings.js';

export type ParsedCallback =
  | { type: 'duel_accept'; matchId: number }
  | { type: 'duel_cancel'; matchId: number }
  | { type: 'quick_join' }
  | { type: 'quick_leave' }
  | { type: 'membership_verify' }
  | { type: 'menu_home' }
  | { type: 'menu_profile' }
  | { type: 'menu_help' }
  | { type: 'menu_rank' }
  | { type: 'menu_history' }
  | { type: 'battle_start'; matchId: number }
  | { type: 'rank_page'; page: number }
  | { type: 'history_page'; page: number }
  | { type: 'history_view'; resultId: number }
  | { type: 'admin_home' }
  | { type: 'admin_cards'; page: number }
  | { type: 'admin_card'; cardId: number }
  | { type: 'admin_upload_help' }
  | { type: 'admin_stats' }
  | { type: 'admin_logs' }
  | { type: 'admin_admins' }
  | { type: 'admin_admins_add' }
  | { type: 'admin_admins_remove'; userId: number }
  | { type: 'admin_admins_remove_confirm'; userId: number }
  | { type: 'admin_search' }
  | { type: 'admin_matches'; page: number }
  | { type: 'admin_match'; resultId: number }
  | { type: 'admin_uploaders' }
  | { type: 'admin_uploader'; userId: number }
  | { type: 'admin_uploader_add' }
  | { type: 'admin_uploader_add_confirm'; userId: number }
  | { type: 'admin_uploader_remove'; userId: number }
  | { type: 'admin_uploader_remove_confirm'; userId: number }
  | { type: 'admin_uploader_cards'; userId: number; page: number }
  | { type: 'admin_uploader_purge'; userId: number }
  | { type: 'admin_uploader_purge_confirm'; userId: number }
  | { type: 'admin_settings' }
  | { type: 'admin_setting'; key: EditableSettingKey }
  | { type: 'admin_reset' }
  | { type: 'admin_reset_confirm' }
  | { type: 'admin_card_toggle'; cardId: number }
  | {
      type: 'admin_card_edit';
      cardId: number;
      field: 'name' | 'power' | 'stamina' | 'agility';
    }
  | { type: 'upload_confirm'; sessionId: string }
  | { type: 'upload_confirm_duplicate'; sessionId: string }
  | { type: 'upload_cancel'; sessionId: string }
  | { type: 'draft_claim'; matchId: number; position: number }
  | { type: 'auction_bid'; matchId: number; auctionId: number; increment: number };

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const CallbackData = {
  duelAccept: (matchId: number): string => `duel:accept:${matchId}`,
  duelCancel: (matchId: number): string => `duel:cancel:${matchId}`,
  quickJoin: (): string => 'quick:join',
  quickLeave: (): string => 'quick:leave',
  membershipVerify: (): string => 'membership:verify',
  menuHome: (): string => 'menu:home',
  menuProfile: (): string => 'menu:profile',
  menuHelp: (): string => 'menu:help',
  menuRank: (): string => 'menu:rank',
  menuHistory: (): string => 'menu:history',
  battleStart: (matchId: number): string => `battle:start:${matchId}`,
  rankPage: (page: number): string => `rank:page:${page}`,
  historyPage: (page: number): string => `history:page:${page}`,
  historyView: (resultId: number): string => `history:view:${resultId}`,
  adminHome: (): string => 'admin:home',
  adminCards: (page: number): string => `admin:cards:${page}`,
  adminCard: (cardId: number): string => `admin:card:${cardId}`,
  adminUploadHelp: (): string => 'admin:upload',
  adminStats: (): string => 'admin:stats',
  adminLogs: (): string => 'admin:logs',
  adminAdmins: (): string => 'admin:admins',
  adminAdminsAdd: (): string => 'admin:admins:add',
  adminAdminsRemove: (userId: number): string => `admin:admins:remove:${userId}`,
  adminAdminsRemoveConfirm: (userId: number): string => `admin:admins:removeok:${userId}`,
  adminSearch: (): string => 'admin:search',
  adminMatches: (page: number): string => `admin:matches:${page}`,
  adminMatch: (resultId: number): string => `admin:match:${resultId}`,
  adminUploaders: (): string => 'admin:uploaders',
  adminUploader: (userId: number): string => `admin:uploader:${userId}`,
  adminUploaderAdd: (): string => 'admin:uploader:add',
  adminUploaderAddConfirm: (userId: number): string => `admin:uploader:addok:${userId}`,
  adminUploaderRemove: (userId: number): string => `admin:uploader:remove:${userId}`,
  adminUploaderRemoveConfirm: (userId: number): string => `admin:uploader:removeok:${userId}`,
  adminUploaderCards: (userId: number, page: number): string =>
    `admin:uploader:cards:${userId}:${page}`,
  adminUploaderPurge: (userId: number): string => `admin:uploader:purge:${userId}`,
  adminUploaderPurgeConfirm: (userId: number): string => `admin:uploader:purgeok:${userId}`,
  adminSettings: (): string => 'admin:settings',
  adminSetting: (key: EditableSettingKey): string => `admin:setting:${key}`,
  adminReset: (): string => 'admin:reset',
  adminResetConfirm: (): string => 'admin:reset:confirm',
  adminCardToggle: (cardId: number): string => `admin:card:toggle:${cardId}`,
  adminCardEdit: (cardId: number, field: 'name' | 'power' | 'stamina' | 'agility'): string =>
    `admin:card:edit:${field}:${cardId}`,
  uploadConfirm: (sessionId: string): string => `upload:confirm:${sessionId}`,
  uploadConfirmDuplicate: (sessionId: string): string => `upload:confirmdup:${sessionId}`,
  uploadCancel: (sessionId: string): string => `upload:cancel:${sessionId}`,
  draftClaim: (matchId: number, position: number): string => `draft:claim:${matchId}:${position}`,
  auctionBid: (matchId: number, auctionId: number, increment: number): string =>
    `auction:bid:${matchId}:${auctionId}:${increment}`,
};

function id(value: string | undefined): number | null {
  if (!isNumericId(value)) return null;
  return Number(value);
}

function pageNumber(value: string | undefined): number | null {
  if (value === undefined) return 0;
  if (!/^\d{1,6}$/.test(value)) return null;
  const page = Number(value);
  return Number.isSafeInteger(page) ? page : null;
}

function draftPosition(value: string | undefined): number | null {
  if (value === undefined || !/^\d$/.test(value)) return null;
  const position = Number(value);
  return position >= 0 && position <= 9 ? position : null;
}

function bidIncrement(value: string | undefined): number | null {
  if (value === undefined) return null;
  const increment = Number(value);
  return increment === 1 || increment === 5 || increment === 10 ? increment : null;
}

export function parseCallback(data: string): ParsedCallback | null {
  const parts = data.split(':');
  const head = parts[0] ?? '';

  if (head === 'duel') {
    const matchId = id(parts[2]);
    if (matchId === null) return null;
    if (parts[1] === 'accept') return { type: 'duel_accept', matchId };
    if (parts[1] === 'cancel') return { type: 'duel_cancel', matchId };
    return null;
  }

  if (head === 'quick') {
    if (parts[1] === 'join' && parts.length === 2) return { type: 'quick_join' };
    if (parts[1] === 'leave' && parts.length === 2) return { type: 'quick_leave' };
    return null;
  }

  if (head === 'membership') {
    return parts[1] === 'verify' ? { type: 'membership_verify' } : null;
  }

  if (head === 'menu') {
    if (parts[1] === 'home') return { type: 'menu_home' };
    if (parts[1] === 'profile') return { type: 'menu_profile' };
    if (parts[1] === 'help') return { type: 'menu_help' };
    if (parts[1] === 'rank') return { type: 'menu_rank' };
    if (parts[1] === 'history') return { type: 'menu_history' };
    return null;
  }

  if (head === 'battle') {
    const matchId = id(parts[2]);
    if (matchId === null || parts[1] !== 'start' || parts.length !== 3) return null;
    return { type: 'battle_start', matchId };
  }

  if (head === 'rank') {
    if (parts[1] !== 'page') return null;
    const page = pageNumber(parts[2]);
    if (page === null) return null;
    return { type: 'rank_page', page };
  }

  if (head === 'history') {
    if (parts[1] === 'page') {
      const page = pageNumber(parts[2]);
      if (page === null) return null;
      return { type: 'history_page', page };
    }
    if (parts[1] === 'view') {
      const resultId = id(parts[2]);
      if (resultId === null) return null;
      return { type: 'history_view', resultId };
    }
    return null;
  }

  if (head === 'upload') {
    const sessionId = parts[2];
    if (!sessionId || !UUID_PATTERN.test(sessionId)) return null;
    if (parts[1] === 'confirm') return { type: 'upload_confirm', sessionId };
    if (parts[1] === 'confirmdup') return { type: 'upload_confirm_duplicate', sessionId };
    if (parts[1] === 'cancel') return { type: 'upload_cancel', sessionId };
    return null;
  }

  if (head === 'draft') {
    if (parts[1] !== 'claim') return null;
    const matchId = id(parts[2]);
    const position = draftPosition(parts[3]);
    if (matchId === null || position === null || parts.length !== 4) return null;
    return { type: 'draft_claim', matchId, position };
  }

  if (head === 'auction') {
    if (parts[1] !== 'bid' || parts.length !== 5) return null;
    const matchId = id(parts[2]);
    const auctionId = id(parts[3]);
    const increment = bidIncrement(parts[4]);
    if (matchId === null || auctionId === null || increment === null) return null;
    return { type: 'auction_bid', matchId, auctionId, increment };
  }

  if (head !== 'admin') return null;

  switch (parts[1]) {
    case 'home':
      return { type: 'admin_home' };
    case 'upload':
      return { type: 'admin_upload_help' };
    case 'stats':
      return { type: 'admin_stats' };
    case 'logs':
      return { type: 'admin_logs' };
    case 'search':
      return { type: 'admin_search' };
    case 'matches': {
      const page = pageNumber(parts[2]);
      if (page === null) return null;
      return { type: 'admin_matches', page };
    }
    case 'match': {
      const resultId = id(parts[2]);
      if (resultId === null) return null;
      return { type: 'admin_match', resultId };
    }
    case 'settings':
      if (parts.length === 2) return { type: 'admin_settings' };
      return null;
    case 'setting': {
      const key = parts[2];
      if (key === undefined || parts.length !== 3 || !isEditableSettingKey(key)) return null;
      return { type: 'admin_setting', key };
    }
    case 'reset':
      if (parts.length === 2) return { type: 'admin_reset' };
      if (parts[2] === 'confirm' && parts.length === 3) return { type: 'admin_reset_confirm' };
      return null;
    case 'uploaders':
      if (parts.length === 2) return { type: 'admin_uploaders' };
      return null;
    case 'uploader': {
      if (parts[2] === 'add' && parts.length === 3) return { type: 'admin_uploader_add' };
      if (parts[2] === 'addok' && parts.length === 4) {
        const userId = id(parts[3]);
        if (userId === null) return null;
        return { type: 'admin_uploader_add_confirm', userId };
      }
      if (parts[2] === 'remove' && parts.length === 4) {
        const userId = id(parts[3]);
        if (userId === null) return null;
        return { type: 'admin_uploader_remove', userId };
      }
      if (parts[2] === 'removeok' && parts.length === 4) {
        const userId = id(parts[3]);
        if (userId === null) return null;
        return { type: 'admin_uploader_remove_confirm', userId };
      }
      if (parts[2] === 'cards' && parts.length === 5) {
        const userId = id(parts[3]);
        const page = pageNumber(parts[4]);
        if (userId === null || page === null) return null;
        return { type: 'admin_uploader_cards', userId, page };
      }
      if (parts[2] === 'purge' && parts.length === 4) {
        const userId = id(parts[3]);
        if (userId === null) return null;
        return { type: 'admin_uploader_purge', userId };
      }
      if (parts[2] === 'purgeok' && parts.length === 4) {
        const userId = id(parts[3]);
        if (userId === null) return null;
        return { type: 'admin_uploader_purge_confirm', userId };
      }
      const userId = id(parts[2]);
      if (userId === null || parts.length !== 3) return null;
      return { type: 'admin_uploader', userId };
    }
    case 'card': {
      if (parts[2] === 'toggle') {
        const cardId = id(parts[3]);
        if (cardId === null) return null;
        return { type: 'admin_card_toggle', cardId };
      }
      if (parts[2] === 'edit') {
        const field = parts[3];
        const cardId = id(parts[4]);
        if (
          cardId === null ||
          (field !== 'name' && field !== 'power' && field !== 'stamina' && field !== 'agility')
        ) {
          return null;
        }
        return { type: 'admin_card_edit', cardId, field };
      }
      const cardId = id(parts[2]);
      if (cardId === null) return null;
      return { type: 'admin_card', cardId };
    }
    case 'cards': {
      const page = pageNumber(parts[2]);
      if (page === null) return null;
      return { type: 'admin_cards', page };
    }
    case 'admins': {
      if (parts.length === 2) return { type: 'admin_admins' };
      if (parts[2] === 'add' && parts.length === 3) return { type: 'admin_admins_add' };
      if (parts[2] === 'remove' && parts.length === 4) {
        const userId = id(parts[3]);
        if (userId === null) return null;
        return { type: 'admin_admins_remove', userId };
      }
      if (parts[2] === 'removeok' && parts.length === 4) {
        const userId = id(parts[3]);
        if (userId === null) return null;
        return { type: 'admin_admins_remove_confirm', userId };
      }
      return null;
    }
    default:
      return null;
  }
}
