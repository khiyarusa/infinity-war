import { describe, expect, it } from 'vitest';
import { CallbackData, parseCallback } from '../../src/game/callbacks.js';

const sessionId = '123e4567-e89b-42d3-a456-426614174000';

describe('callback data', () => {
  it.each([
    [CallbackData.duelAccept(42), { type: 'duel_accept', matchId: 42 }],
    [CallbackData.duelCancel(7), { type: 'duel_cancel', matchId: 7 }],
    [CallbackData.quickJoin(), { type: 'quick_join' }],
    [CallbackData.quickLeave(), { type: 'quick_leave' }],
    [CallbackData.membershipVerify(), { type: 'membership_verify' }],
    [CallbackData.menuHome(), { type: 'menu_home' }],
    [CallbackData.menuProfile(), { type: 'menu_profile' }],
    [CallbackData.menuHelp(), { type: 'menu_help' }],
    [CallbackData.menuRank(), { type: 'menu_rank' }],
    [CallbackData.menuHistory(), { type: 'menu_history' }],
    [CallbackData.battleStart(42), { type: 'battle_start', matchId: 42 }],
    [CallbackData.rankPage(0), { type: 'rank_page', page: 0 }],
    [CallbackData.rankPage(2), { type: 'rank_page', page: 2 }],
    [CallbackData.historyPage(0), { type: 'history_page', page: 0 }],
    [CallbackData.historyPage(1), { type: 'history_page', page: 1 }],
    [CallbackData.historyView(7), { type: 'history_view', resultId: 7 }],
    [CallbackData.adminHome(), { type: 'admin_home' }],
    [CallbackData.adminCards(0), { type: 'admin_cards', page: 0 }],
    [CallbackData.adminCards(3), { type: 'admin_cards', page: 3 }],
    [CallbackData.adminCard(12), { type: 'admin_card', cardId: 12 }],
    [CallbackData.adminUploadHelp(), { type: 'admin_upload_help' }],
    [CallbackData.adminStats(), { type: 'admin_stats' }],
    [CallbackData.adminLogs(), { type: 'admin_logs' }],
    [CallbackData.adminAdmins(), { type: 'admin_admins' }],
    [CallbackData.adminAdminsAdd(), { type: 'admin_admins_add' }],
    [CallbackData.adminAdminsRemove(99), { type: 'admin_admins_remove', userId: 99 }],
    [
      CallbackData.adminAdminsRemoveConfirm(99),
      { type: 'admin_admins_remove_confirm', userId: 99 },
    ],
    [CallbackData.adminSearch(), { type: 'admin_search' }],
    [CallbackData.adminMatches(0), { type: 'admin_matches', page: 0 }],
    [CallbackData.adminMatches(1), { type: 'admin_matches', page: 1 }],
    [CallbackData.adminMatch(9), { type: 'admin_match', resultId: 9 }],
    [CallbackData.adminUploaders(), { type: 'admin_uploaders' }],
    [CallbackData.adminUploader(9), { type: 'admin_uploader', userId: 9 }],
    [CallbackData.adminUploaderAdd(), { type: 'admin_uploader_add' }],
    [CallbackData.adminUploaderAddConfirm(9), { type: 'admin_uploader_add_confirm', userId: 9 }],
    [CallbackData.adminUploaderRemove(9), { type: 'admin_uploader_remove', userId: 9 }],
    [
      CallbackData.adminUploaderRemoveConfirm(9),
      { type: 'admin_uploader_remove_confirm', userId: 9 },
    ],
    [CallbackData.adminUploaderCards(9, 0), { type: 'admin_uploader_cards', userId: 9, page: 0 }],
    [CallbackData.adminUploaderPurge(9), { type: 'admin_uploader_purge', userId: 9 }],
    [
      CallbackData.adminUploaderPurgeConfirm(9),
      { type: 'admin_uploader_purge_confirm', userId: 9 },
    ],
    [CallbackData.adminSettings(), { type: 'admin_settings' }],
    [CallbackData.adminSetting('upload_group'), { type: 'admin_setting', key: 'upload_group' }],
    [
      CallbackData.adminSetting('support_username'),
      { type: 'admin_setting', key: 'support_username' },
    ],
    [CallbackData.adminReset(), { type: 'admin_reset' }],
    [CallbackData.adminResetConfirm(), { type: 'admin_reset_confirm' }],
    [CallbackData.adminCardToggle(9), { type: 'admin_card_toggle', cardId: 9 }],
    [
      CallbackData.adminCardEdit(9, 'power'),
      { type: 'admin_card_edit', cardId: 9, field: 'power' },
    ],
    [CallbackData.uploadConfirm(sessionId), { type: 'upload_confirm', sessionId }],
    [
      CallbackData.uploadConfirmDuplicate(sessionId),
      { type: 'upload_confirm_duplicate', sessionId },
    ],
    [CallbackData.uploadCancel(sessionId), { type: 'upload_cancel', sessionId }],
    [CallbackData.draftClaim(42, 7), { type: 'draft_claim', matchId: 42, position: 7 }],
    [
      CallbackData.auctionBid(42, 99, 5),
      { type: 'auction_bid', matchId: 42, auctionId: 99, increment: 5 },
    ],
  ])('round-trips %s', (data, expected) => {
    expect(parseCallback(data)).toEqual(expected);
  });

  it('rejects malformed and forged callback payloads', () => {
    expect(parseCallback('')).toBeNull();
    expect(parseCallback('duel:accept:abc')).toBeNull();
    expect(parseCallback('duel:accept:0')).toBeNull();
    expect(parseCallback('duel:destroy:1')).toBeNull();
    expect(parseCallback('upload:confirm:not-a-uuid')).toBeNull();
    expect(parseCallback('admin:card:-1')).toBeNull();
    expect(parseCallback('draft:claim:1:10')).toBeNull();
    expect(parseCallback('draft:claim:1:-1')).toBeNull();
    expect(parseCallback('auction:bid:1:2:3')).toBeNull();
    expect(parseCallback('auction:bid:1:2:5:extra')).toBeNull();
    expect(parseCallback('admin:card:edit:mana:1')).toBeNull();
    expect(parseCallback('battle:start:0')).toBeNull();
    expect(parseCallback('rank:page:-1')).toBeNull();
    expect(parseCallback('admin:cards:-1')).toBeNull();
    expect(parseCallback('admin:matches:abc')).toBeNull();
    expect(parseCallback('admin:setting:unknown')).toBeNull();
    expect(parseCallback('admin:reset:extra')).toBeNull();
    expect(parseCallback('unknown:thing')).toBeNull();
  });

  it('never embeds the acting user in callback data', () => {
    const data = CallbackData.duelAccept(15);
    expect(data).not.toMatch(/user|900000001/);
    expect(Buffer.byteLength(data, 'utf8')).toBeLessThanOrEqual(64);
  });
});
