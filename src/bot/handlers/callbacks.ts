import type { Context } from 'grammy';
import type { AppDependencies } from '../../app/dependencies.js';
import { parseCallback } from '../../game/callbacks.js';
import { answerCallback, adminFacingError, playerFacingError } from '../helpers.js';
import {
  handleAcceptChallenge,
  handleAuctionBid,
  handleCancelChallenge,
  handleDraftClaim,
  handleQuickJoin,
  handleQuickLeave,
} from './duel.js';
import {
  handleHistoryPage,
  handleHistoryView,
  handleMenuHelp,
  handleMenuHistory,
  handleMenuHome,
  handleMenuProfile,
  handleMenuRank,
  handleMembershipVerify,
  handleRankPage,
} from './player.js';
import {
  handleAdminAddPrompt,
  handleAdminAdmins,
  handleAdminCard,
  handleAdminCardEditPrompt,
  handleAdminCardToggle,
  handleAdminCards,
  handleAdminHome,
  handleAdminLogs,
  handleAdminMatch,
  handleAdminMatches,
  handleAdminUploader,
  handleAdminUploaderAddConfirm,
  handleAdminUploaderAddPrompt,
  handleAdminUploaderCards,
  handleAdminUploaderPurgeConfirm,
  handleAdminUploaderPurgePrompt,
  handleAdminUploaderRemoveConfirm,
  handleAdminUploaderRemovePrompt,
  handleAdminUploaders,
  handleAdminRemoveConfirm,
  handleAdminRemovePrompt,
  handleAdminResetConfirmPrompt,
  handleAdminResetPanel,
  handleAdminSearchPrompt,
  handleAdminSettingPrompt,
  handleAdminSettings,
  handleAdminStats,
  handleAdminUploadHelp,
} from './admin.js';
import { handleUploadCancel, handleUploadConfirm } from './upload.js';
import { handleBattleStart } from './battle.js';

export async function handleCallback(ctx: Context, deps: AppDependencies): Promise<void> {
  const data = ctx.callbackQuery?.data;
  if (!data) return;
  const parsed = parseCallback(data);
  if (!parsed) {
    await answerCallback(ctx, 'This button is no longer valid.', true);
    return;
  }

  try {
    switch (parsed.type) {
      case 'duel_accept':
        await handleAcceptChallenge(ctx, parsed.matchId, deps);
        return;
      case 'duel_cancel':
        await handleCancelChallenge(ctx, parsed.matchId, deps);
        return;
      case 'quick_join':
        await handleQuickJoin(ctx, deps);
        return;
      case 'quick_leave':
        await handleQuickLeave(ctx, deps);
        return;
      case 'draft_claim':
        await handleDraftClaim(ctx, parsed.matchId, parsed.position, deps);
        return;
      case 'auction_bid':
        await handleAuctionBid(ctx, parsed.matchId, parsed.auctionId, parsed.increment, deps);
        return;
      case 'membership_verify':
        await handleMembershipVerify(ctx, deps);
        return;
      case 'menu_home':
        await handleMenuHome(ctx, deps);
        return;
      case 'menu_profile':
        await handleMenuProfile(ctx, deps);
        return;
      case 'menu_help':
        await handleMenuHelp(ctx, deps);
        return;
      case 'menu_rank':
        await handleMenuRank(ctx, deps);
        return;
      case 'menu_history':
        await handleMenuHistory(ctx, deps);
        return;
      case 'rank_page':
        await handleRankPage(ctx, parsed.page, deps);
        return;
      case 'history_page':
        await handleHistoryPage(ctx, parsed.page, deps);
        return;
      case 'history_view':
        await handleHistoryView(ctx, parsed.resultId, deps);
        return;
      case 'battle_start':
        await handleBattleStart(ctx, parsed.matchId, deps);
        return;
      case 'upload_confirm':
        await handleUploadConfirm(ctx, parsed.sessionId, false, deps);
        return;
      case 'upload_confirm_duplicate':
        await handleUploadConfirm(ctx, parsed.sessionId, true, deps);
        return;
      case 'upload_cancel':
        await handleUploadCancel(ctx, parsed.sessionId, deps);
        return;
      case 'admin_home':
        await handleAdminHome(ctx, deps);
        return;
      case 'admin_cards':
        await handleAdminCards(ctx, parsed.page, deps);
        return;
      case 'admin_card':
        await handleAdminCard(ctx, parsed.cardId, deps);
        return;
      case 'admin_upload_help':
        await handleAdminUploadHelp(ctx, deps);
        return;
      case 'admin_stats':
        await handleAdminStats(ctx, deps);
        return;
      case 'admin_logs':
        await handleAdminLogs(ctx, deps);
        return;
      case 'admin_admins':
        await handleAdminAdmins(ctx, deps);
        return;
      case 'admin_admins_add':
        await handleAdminAddPrompt(ctx, deps);
        return;
      case 'admin_admins_remove':
        await handleAdminRemovePrompt(ctx, parsed.userId, deps);
        return;
      case 'admin_admins_remove_confirm':
        await handleAdminRemoveConfirm(ctx, parsed.userId, deps);
        return;
      case 'admin_search':
        await handleAdminSearchPrompt(ctx, deps);
        return;
      case 'admin_matches':
        await handleAdminMatches(ctx, parsed.page, deps);
        return;
      case 'admin_match':
        await handleAdminMatch(ctx, parsed.resultId, deps);
        return;
      case 'admin_uploaders':
        await handleAdminUploaders(ctx, deps);
        return;
      case 'admin_uploader':
        await handleAdminUploader(ctx, parsed.userId, deps);
        return;
      case 'admin_uploader_add':
        await handleAdminUploaderAddPrompt(ctx, deps);
        return;
      case 'admin_uploader_add_confirm':
        await handleAdminUploaderAddConfirm(ctx, parsed.userId, deps);
        return;
      case 'admin_uploader_remove':
        await handleAdminUploaderRemovePrompt(ctx, parsed.userId, deps);
        return;
      case 'admin_uploader_remove_confirm':
        await handleAdminUploaderRemoveConfirm(ctx, parsed.userId, deps);
        return;
      case 'admin_uploader_cards':
        await handleAdminUploaderCards(ctx, parsed.userId, parsed.page, deps);
        return;
      case 'admin_uploader_purge':
        await handleAdminUploaderPurgePrompt(ctx, parsed.userId, deps);
        return;
      case 'admin_uploader_purge_confirm':
        await handleAdminUploaderPurgeConfirm(ctx, parsed.userId, deps);
        return;
      case 'admin_card_toggle':
        await handleAdminCardToggle(ctx, parsed.cardId, deps);
        return;
      case 'admin_card_edit':
        await handleAdminCardEditPrompt(ctx, parsed.cardId, parsed.field, deps);
        return;
      case 'admin_settings':
        await handleAdminSettings(ctx, deps);
        return;
      case 'admin_setting':
        await handleAdminSettingPrompt(ctx, parsed.key, deps);
        return;
      case 'admin_reset':
        await handleAdminResetPanel(ctx, deps);
        return;
      case 'admin_reset_confirm':
        await handleAdminResetConfirmPrompt(ctx, deps);
        return;
      default: {
        const exhaustive: never = parsed;
        throw new Error(`Unhandled callback: ${String(exhaustive)}`);
      }
    }
  } catch (error) {
    deps.logger.warn({ err: error, callbackType: parsed.type }, 'callback handling failed');
    const isAdminAction = parsed.type.startsWith('admin_') || parsed.type.startsWith('upload_');
    await answerCallback(
      ctx,
      isAdminAction ? adminFacingError(error) : playerFacingError(error),
      true,
    );
  } finally {
    // Always acknowledge the callback so Telegram stops the loading state.
    // Handlers that already sent an answer are unaffected (the extra answer is ignored).
    await answerCallback(ctx);
  }
}
