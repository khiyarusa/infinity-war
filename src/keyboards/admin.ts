import { CallbackData } from '../game/callbacks.js';
import type { AdminEntry } from '../services/permission-service.js';
import type { InlineKeyboardMarkup } from '../telegram/types.js';

export function adminHomeKeyboard(isOwner: boolean): InlineKeyboardMarkup {
  const rows: InlineKeyboardMarkup['inline_keyboard'] = [
    [
      { text: '🃏 مدیریت کارت‌ها', callback_data: CallbackData.adminCards(0) },
      { text: '📤 راهنمای آپلود', callback_data: CallbackData.adminUploadHelp() },
    ],
    [
      { text: '📊 آمار ربات', callback_data: CallbackData.adminStats() },
      { text: '🧾 گزارش اقدامات', callback_data: CallbackData.adminLogs() },
    ],
    [{ text: '🔄 بازخوانی پنل', callback_data: CallbackData.adminHome() }],
  ];
  if (isOwner) {
    rows.splice(2, 0, [{ text: '👥 مدیریت مدیران', callback_data: CallbackData.adminAdmins() }]);
  }
  return { inline_keyboard: rows };
}

export function adminBackKeyboard(): InlineKeyboardMarkup {
  return {
    inline_keyboard: [[{ text: '🔙 بازگشت به پنل', callback_data: CallbackData.adminHome() }]],
  };
}

export function adminCardsKeyboard(page: number, totalPages: number): InlineKeyboardMarkup {
  const navigation: InlineKeyboardMarkup['inline_keyboard'][number] = [];
  if (page > 0) {
    navigation.push({ text: '⬅️ قبلی', callback_data: CallbackData.adminCards(page - 1) });
  }
  if (page + 1 < totalPages) {
    navigation.push({ text: 'بعدی ➡️', callback_data: CallbackData.adminCards(page + 1) });
  }
  const rows: InlineKeyboardMarkup['inline_keyboard'] = [];
  if (navigation.length > 0) rows.push(navigation);
  rows.push([{ text: '🔎 جستجوی کارت', callback_data: CallbackData.adminSearch() }]);
  rows.push([{ text: '🔙 بازگشت به پنل', callback_data: CallbackData.adminHome() }]);
  return { inline_keyboard: rows };
}

export function adminCardKeyboard(page: number): InlineKeyboardMarkup {
  return {
    inline_keyboard: [
      [{ text: '🔙 بازگشت به فهرست', callback_data: CallbackData.adminCards(page) }],
    ],
  };
}

export function adminSearchPromptKeyboard(): InlineKeyboardMarkup {
  return {
    inline_keyboard: [
      [{ text: '🔙 بازگشت به کارت‌ها', callback_data: CallbackData.adminCards(0) }],
    ],
  };
}

export function adminSearchResultsKeyboard(): InlineKeyboardMarkup {
  return {
    inline_keyboard: [
      [{ text: '🔎 جستجوی دیگر', callback_data: CallbackData.adminSearch() }],
      [{ text: '🔙 بازگشت به کارت‌ها', callback_data: CallbackData.adminCards(0) }],
    ],
  };
}

export function adminStatsKeyboard(): InlineKeyboardMarkup {
  return {
    inline_keyboard: [
      [{ text: '🔄 بروزرسانی آمار', callback_data: CallbackData.adminStats() }],
      [{ text: '🔙 بازگشت به پنل', callback_data: CallbackData.adminHome() }],
    ],
  };
}

export function adminLogsKeyboard(): InlineKeyboardMarkup {
  return {
    inline_keyboard: [
      [{ text: '🔄 بروزرسانی گزارش', callback_data: CallbackData.adminLogs() }],
      [{ text: '🔙 بازگشت به پنل', callback_data: CallbackData.adminHome() }],
    ],
  };
}

export function adminAdminsKeyboard(entries: AdminEntry[]): InlineKeyboardMarkup {
  const rows: InlineKeyboardMarkup['inline_keyboard'] = [
    [{ text: '➕ افزودن مدیر', callback_data: CallbackData.adminAdminsAdd() }],
  ];
  for (const entry of entries) {
    if (entry.roles.includes('owner')) continue;
    rows.push([
      {
        text: `🗑 حذف ${entry.firstName}`.slice(0, 60),
        callback_data: CallbackData.adminAdminsRemove(entry.userId),
      },
    ]);
  }
  rows.push([{ text: '🔙 بازگشت به پنل', callback_data: CallbackData.adminHome() }]);
  return { inline_keyboard: rows };
}

export function adminRemoveConfirmKeyboard(userId: number): InlineKeyboardMarkup {
  return {
    inline_keyboard: [
      [
        {
          text: '✅ تأیید حذف',
          callback_data: CallbackData.adminAdminsRemoveConfirm(userId),
        },
      ],
      [{ text: '✖ انصراف', callback_data: CallbackData.adminAdmins() }],
    ],
  };
}

export function adminAddAdminKeyboard(): InlineKeyboardMarkup {
  return {
    inline_keyboard: [[{ text: '✖ انصراف', callback_data: CallbackData.adminAdmins() }]],
  };
}

export function uploadWizardKeyboard(sessionId: string): InlineKeyboardMarkup {
  return {
    inline_keyboard: [
      [{ text: '✖ لغو آپلود', callback_data: CallbackData.uploadCancel(sessionId) }],
    ],
  };
}

export function uploadConfirmKeyboard(
  sessionId: string,
  hasDuplicates: boolean,
): InlineKeyboardMarkup {
  const confirm = hasDuplicates
    ? {
        text: '✅ ثبت با وجود تکرار',
        callback_data: CallbackData.uploadConfirmDuplicate(sessionId),
      }
    : { text: '✅ ثبت نهایی کارت', callback_data: CallbackData.uploadConfirm(sessionId) };
  return {
    inline_keyboard: [
      [confirm],
      [{ text: '✖ لغو آپلود', callback_data: CallbackData.uploadCancel(sessionId) }],
    ],
  };
}
