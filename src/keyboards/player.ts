import { CallbackData } from '../game/callbacks.js';
import type { InlineKeyboardMarkup } from '../telegram/types.js';

export function mainMenuKeyboard(supportUsername: string | null): InlineKeyboardMarkup {
  const rows: InlineKeyboardMarkup['inline_keyboard'] = [
    [{ text: '🏆 My Profile', callback_data: CallbackData.menuProfile() }],
    [
      { text: '⚔️ Ranking', callback_data: CallbackData.menuRank() },
      { text: '📜 History', callback_data: CallbackData.menuHistory() },
    ],
    [{ text: '📖 How to Play', callback_data: CallbackData.menuHelp() }],
  ];
  if (supportUsername) {
    rows.push([{ text: '🛟 Support', url: `https://t.me/${supportUsername}` }]);
  }
  return { inline_keyboard: rows };
}

export function privateDuelKeyboard(botUsername: string | null): InlineKeyboardMarkup {
  const rows: InlineKeyboardMarkup['inline_keyboard'] = [
    [{ text: '📖 How to Play', callback_data: CallbackData.menuHelp() }],
  ];
  if (botUsername) {
    rows.unshift([
      { text: '➕ Add to a Group', url: `https://t.me/${botUsername}?startgroup=true` },
    ]);
  }
  return { inline_keyboard: rows };
}

export function duelLobbyKeyboard(matchId: number): InlineKeyboardMarkup {
  return {
    inline_keyboard: [
      [{ text: '⚔️ ACCEPT CHALLENGE', callback_data: CallbackData.duelAccept(matchId) }],
      [{ text: '⚡ QUICK MATCH', callback_data: CallbackData.quickJoin() }],
      [{ text: '✖ CANCEL CHALLENGE', callback_data: CallbackData.duelCancel(matchId) }],
    ],
  };
}

export function queueKeyboard(): InlineKeyboardMarkup {
  return {
    inline_keyboard: [[{ text: '✖ LEAVE QUEUE', callback_data: CallbackData.quickLeave() }]],
  };
}

export function membershipKeyboard(inviteUrl: string): InlineKeyboardMarkup {
  return {
    inline_keyboard: [
      [{ text: '📣 JOIN CHANNEL', url: inviteUrl }],
      [{ text: '✅ VERIFY MEMBERSHIP', callback_data: CallbackData.membershipVerify() }],
    ],
  };
}

export function membershipVerifiedKeyboard(): InlineKeyboardMarkup {
  return {
    inline_keyboard: [
      [{ text: '🏆 My Profile', callback_data: CallbackData.menuProfile() }],
      [{ text: '📖 How to Play', callback_data: CallbackData.menuHelp() }],
    ],
  };
}

export function profileKeyboard(): InlineKeyboardMarkup {
  return {
    inline_keyboard: [
      [
        { text: '⚔️ Ranking', callback_data: CallbackData.menuRank() },
        { text: '📜 History', callback_data: CallbackData.menuHistory() },
      ],
      [{ text: '📖 How to Play', callback_data: CallbackData.menuHelp() }],
      [{ text: '🔙 Home', callback_data: CallbackData.menuHome() }],
    ],
  };
}

export function helpKeyboard(): InlineKeyboardMarkup {
  return {
    inline_keyboard: [
      [{ text: '🏆 My Profile', callback_data: CallbackData.menuProfile() }],
      [{ text: '🔙 Home', callback_data: CallbackData.menuHome() }],
    ],
  };
}
