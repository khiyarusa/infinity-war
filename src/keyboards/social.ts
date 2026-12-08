import { CallbackData } from '../game/callbacks.js';
import type { HistoryEntry, HistoryPage } from '../services/history-service.js';
import type { LeaderboardPage } from '../services/ranking-service.js';
import type { InlineKeyboardMarkup } from '../telegram/types.js';

export function rankKeyboard(page: LeaderboardPage): InlineKeyboardMarkup {
  const navigation: InlineKeyboardMarkup['inline_keyboard'][number] = [];
  if (page.page > 0) {
    navigation.push({ text: '⬅️ Prev', callback_data: CallbackData.rankPage(page.page - 1) });
  }
  if (page.page + 1 < page.totalPages) {
    navigation.push({ text: 'Next ➡️', callback_data: CallbackData.rankPage(page.page + 1) });
  }
  const rows: InlineKeyboardMarkup['inline_keyboard'] = [];
  if (navigation.length > 0) rows.push(navigation);
  rows.push([
    { text: '🏆 Profile', callback_data: CallbackData.menuProfile() },
    { text: '📜 History', callback_data: CallbackData.menuHistory() },
  ]);
  rows.push([{ text: '🔙 Home', callback_data: CallbackData.menuHome() }]);
  return { inline_keyboard: rows };
}

export function historyKeyboard(
  page: HistoryPage,
  entries: HistoryEntry[],
  viewerId: number,
): InlineKeyboardMarkup {
  const rows: InlineKeyboardMarkup['inline_keyboard'] = entries.map((entry) => {
    const opponent = entry.challengerId === viewerId ? entry.opponentName : entry.challengerName;
    const outcome =
      entry.rawOutcome === 'draw'
        ? 'DRAW'
        : (entry.rawOutcome === 'challenger_win') === (entry.challengerId === viewerId)
          ? 'WIN'
          : 'LOSS';
    return [
      {
        text: `${outcome} · vs ${opponent}`.slice(0, 60),
        callback_data: CallbackData.historyView(entry.resultId),
      },
    ];
  });
  const navigation: InlineKeyboardMarkup['inline_keyboard'][number] = [];
  if (page.page > 0) {
    navigation.push({ text: '⬅️ Prev', callback_data: CallbackData.historyPage(page.page - 1) });
  }
  if (page.page + 1 < page.totalPages) {
    navigation.push({ text: 'Next ➡️', callback_data: CallbackData.historyPage(page.page + 1) });
  }
  if (navigation.length > 0) rows.push(navigation);
  rows.push([
    { text: '🏆 Rank', callback_data: CallbackData.menuRank() },
    { text: '🔙 Home', callback_data: CallbackData.menuHome() },
  ]);
  return { inline_keyboard: rows };
}

export function historyDetailKeyboard(page: number): InlineKeyboardMarkup {
  return {
    inline_keyboard: [
      [{ text: '🔙 Match History', callback_data: CallbackData.historyPage(page) }],
    ],
  };
}
