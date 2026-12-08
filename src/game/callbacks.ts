import { isNumericId } from '../shared/validation.js';

export type ParsedCallback =
  | { type: 'duel_accept'; matchId: number }
  | { type: 'duel_cancel'; matchId: number }
  | { type: 'quick_join' }
  | { type: 'quick_leave' }
  | { type: 'membership_verify' }
  | { type: 'menu_home' }
  | { type: 'menu_profile' }
  | { type: 'menu_help' }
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
    case 'cards': {
      const page = parts[2] === undefined ? 0 : id(parts[2]);
      if (page === null) return null;
      return { type: 'admin_cards', page };
    }
    case 'card': {
      const cardId = id(parts[2]);
      if (cardId === null) return null;
      return { type: 'admin_card', cardId };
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
