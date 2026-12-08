import { CallbackData } from '../game/callbacks.js';
import type { CardRow } from '../database/types.js';
import type { HistoryPage } from '../services/history-service.js';
import type { UploaderDetail, UploaderSummary } from '../services/uploader-service.js';
import type { ResetPreview } from '../services/database-reset-service.js';
import type { EditableSettingKey } from '../shared/settings.js';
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
    [
      { text: '🗂 تاریخچه مسابقات', callback_data: CallbackData.adminMatches(0) },
      { text: '👥 آپلودرها', callback_data: CallbackData.adminUploaders() },
    ],
    [{ text: '🔄 بازخوانی پنل', callback_data: CallbackData.adminHome() }],
  ];
  if (isOwner) {
    rows.splice(2, 0, [{ text: '👥 مدیریت مدیران', callback_data: CallbackData.adminAdmins() }]);
    rows.splice(4, 0, [
      { text: '⚙️ تنظیمات', callback_data: CallbackData.adminSettings() },
      { text: '🧹 ریست دیتابیس', callback_data: CallbackData.adminReset() },
    ]);
  }
  return { inline_keyboard: rows };
}

export function adminBackKeyboard(): InlineKeyboardMarkup {
  return {
    inline_keyboard: [[{ text: '🔙 بازگشت به پنل', callback_data: CallbackData.adminHome() }]],
  };
}

export function adminCardsKeyboard(
  page: number,
  totalPages: number,
  cards: CardRow[],
): InlineKeyboardMarkup {
  const navigation: InlineKeyboardMarkup['inline_keyboard'][number] = [];
  if (page > 0) {
    navigation.push({ text: '⬅️ قبلی', callback_data: CallbackData.adminCards(page - 1) });
  }
  if (page + 1 < totalPages) {
    navigation.push({ text: 'بعدی ➡️', callback_data: CallbackData.adminCards(page + 1) });
  }
  const rows: InlineKeyboardMarkup['inline_keyboard'] = [];
  for (const card of cards) {
    rows.push([
      {
        text: `${card.is_active ? '🟢' : '⛔️'} #${card.id} ${card.name}`.slice(0, 60),
        callback_data: CallbackData.adminCard(card.id),
      },
    ]);
  }
  if (navigation.length > 0) rows.push(navigation);
  rows.push([{ text: '🔎 جستجوی کارت', callback_data: CallbackData.adminSearch() }]);
  rows.push([{ text: '🔙 بازگشت به پنل', callback_data: CallbackData.adminHome() }]);
  return { inline_keyboard: rows };
}

export function adminCardKeyboard(page: number, card: CardRow): InlineKeyboardMarkup {
  return {
    inline_keyboard: [
      [
        {
          text: card.is_active ? '⛔️ غیرفعال کردن' : '✅ فعال کردن',
          callback_data: CallbackData.adminCardToggle(card.id),
        },
      ],
      [
        { text: '✏️ نام', callback_data: CallbackData.adminCardEdit(card.id, 'name') },
        { text: '⚡ قدرت', callback_data: CallbackData.adminCardEdit(card.id, 'power') },
      ],
      [
        { text: '🛡️ استقامت', callback_data: CallbackData.adminCardEdit(card.id, 'stamina') },
        { text: '🌀 چابکی', callback_data: CallbackData.adminCardEdit(card.id, 'agility') },
      ],
      [{ text: '🔙 بازگشت به فهرست', callback_data: CallbackData.adminCards(page) }],
    ],
  };
}

export function adminCardEditKeyboard(page: number, cardId: number): InlineKeyboardMarkup {
  return {
    inline_keyboard: [
      [{ text: '✖ انصراف', callback_data: CallbackData.adminCard(cardId) }],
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

export function adminSearchResultsKeyboard(cards: CardRow[]): InlineKeyboardMarkup {
  const rows: InlineKeyboardMarkup['inline_keyboard'] = cards.map((card) => [
    {
      text: `${card.is_active ? '🟢' : '⛔️'} #${card.id} ${card.name}`.slice(0, 60),
      callback_data: CallbackData.adminCard(card.id),
    },
  ]);
  rows.push([{ text: '🔎 جستجوی دیگر', callback_data: CallbackData.adminSearch() }]);
  rows.push([{ text: '🔙 بازگشت به کارت‌ها', callback_data: CallbackData.adminCards(0) }]);
  return { inline_keyboard: rows };
}

export function adminUploadersKeyboard(entries: UploaderSummary[]): InlineKeyboardMarkup {
  const rows: InlineKeyboardMarkup['inline_keyboard'] = [
    [{ text: '➕ افزودن آپلودر', callback_data: CallbackData.adminUploaderAdd() }],
  ];
  for (const entry of entries) {
    const name = [entry.user.first_name, entry.user.last_name ?? '']
      .filter(Boolean)
      .join(' ')
      .trim();
    rows.push([
      {
        text: `${entry.hasUploaderRole ? '🏷' : '⛔️'} ${name || 'بدون نام'} · ${entry.totalCards} 🃏`.slice(
          0,
          60,
        ),
        callback_data: CallbackData.adminUploader(entry.user.telegram_id),
      },
    ]);
  }
  rows.push([{ text: '🔙 بازگشت به پنل', callback_data: CallbackData.adminHome() }]);
  return { inline_keyboard: rows };
}

export function adminUploaderDetailKeyboard(detail: UploaderDetail): InlineKeyboardMarkup {
  const rows: InlineKeyboardMarkup['inline_keyboard'] = [];
  if (detail.totalCards > 0) {
    rows.push([
      {
        text: '🃏 مشاهده کارت‌ها',
        callback_data: CallbackData.adminUploaderCards(detail.user.telegram_id, 0),
      },
    ]);
  }
  if (detail.hasUploaderRole) {
    rows.push([
      {
        text: '🗑 حذف نقش آپلودر',
        callback_data: CallbackData.adminUploaderRemove(detail.user.telegram_id),
      },
    ]);
  }
  if (detail.totalCards > 0) {
    rows.push([
      {
        text: '🧨 پاک‌سازی کارت‌ها',
        callback_data: CallbackData.adminUploaderPurge(detail.user.telegram_id),
      },
    ]);
  }
  rows.push([{ text: '🔙 بازگشت به آپلودرها', callback_data: CallbackData.adminUploaders() }]);
  return { inline_keyboard: rows };
}

export function adminUploaderAddKeyboard(): InlineKeyboardMarkup {
  return {
    inline_keyboard: [[{ text: '✖ انصراف', callback_data: CallbackData.adminUploaders() }]],
  };
}

export function adminUploaderAddConfirmKeyboard(userId: number): InlineKeyboardMarkup {
  return {
    inline_keyboard: [
      [{ text: '✅ تأیید افزودن', callback_data: CallbackData.adminUploaderAddConfirm(userId) }],
      [{ text: '✖ انصراف', callback_data: CallbackData.adminUploaders() }],
    ],
  };
}

export function adminUploaderRemoveConfirmKeyboard(userId: number): InlineKeyboardMarkup {
  return {
    inline_keyboard: [
      [
        {
          text: '✅ حذف نقش آپلودر',
          callback_data: CallbackData.adminUploaderRemoveConfirm(userId),
        },
      ],
      [{ text: '✖ انصراف', callback_data: CallbackData.adminUploader(userId) }],
    ],
  };
}

export function adminUploaderPurgeConfirmKeyboard(userId: number): InlineKeyboardMarkup {
  return {
    inline_keyboard: [
      [
        {
          text: '🧨 تأیید پاک‌سازی',
          callback_data: CallbackData.adminUploaderPurgeConfirm(userId),
        },
      ],
      [{ text: '✖ انصراف', callback_data: CallbackData.adminUploader(userId) }],
    ],
  };
}

export function adminUploaderCardsKeyboard(
  userId: number,
  page: number,
  totalPages: number,
  cards: CardRow[],
): InlineKeyboardMarkup {
  const rows: InlineKeyboardMarkup['inline_keyboard'] = cards.map((card) => [
    {
      text: `${card.is_active ? '🟢' : '⛔️'} #${card.id} ${card.name}`.slice(0, 60),
      callback_data: CallbackData.adminCard(card.id),
    },
  ]);
  const navigation: InlineKeyboardMarkup['inline_keyboard'][number] = [];
  if (page > 0) {
    navigation.push({
      text: '⬅️ قبلی',
      callback_data: CallbackData.adminUploaderCards(userId, page - 1),
    });
  }
  if (page + 1 < totalPages) {
    navigation.push({
      text: 'بعدی ➡️',
      callback_data: CallbackData.adminUploaderCards(userId, page + 1),
    });
  }
  if (navigation.length > 0) rows.push(navigation);
  rows.push([{ text: '🔙 جزئیات آپلودر', callback_data: CallbackData.adminUploader(userId) }]);
  return { inline_keyboard: rows };
}

export function adminMatchesKeyboard(page: HistoryPage): InlineKeyboardMarkup {
  const rows: InlineKeyboardMarkup['inline_keyboard'] = page.entries.map((entry) => [
    {
      text: `#${entry.resultId} · ${entry.challengerName} vs ${entry.opponentName}`.slice(0, 60),
      callback_data: CallbackData.adminMatch(entry.resultId),
    },
  ]);
  const navigation: InlineKeyboardMarkup['inline_keyboard'][number] = [];
  if (page.page > 0) {
    navigation.push({ text: '⬅️ قبلی', callback_data: CallbackData.adminMatches(page.page - 1) });
  }
  if (page.page + 1 < page.totalPages) {
    navigation.push({ text: 'بعدی ➡️', callback_data: CallbackData.adminMatches(page.page + 1) });
  }
  if (navigation.length > 0) rows.push(navigation);
  rows.push([{ text: '🔙 بازگشت به پنل', callback_data: CallbackData.adminHome() }]);
  return { inline_keyboard: rows };
}

export function adminMatchDetailKeyboard(page: number): InlineKeyboardMarkup {
  return {
    inline_keyboard: [
      [{ text: '🔙 تاریخچه مسابقات', callback_data: CallbackData.adminMatches(page) }],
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

export function adminSettingsKeyboard(): InlineKeyboardMarkup {
  const keys: Array<{ key: EditableSettingKey; label: string }> = [
    { key: 'upload_group', label: '📤 گروه آپلود' },
    { key: 'archive_channel', label: '🗄 کانال آرشیو' },
    { key: 'membership_chat', label: '🛡 چت عضویت' },
    { key: 'membership_invite', label: '🔗 لینک دعوت' },
    { key: 'support_username', label: '🛟 پشتیبانی' },
  ];
  const rows: InlineKeyboardMarkup['inline_keyboard'] = keys.map((entry) => [
    { text: entry.label, callback_data: CallbackData.adminSetting(entry.key) },
  ]);
  rows.push([{ text: '🔙 بازگشت به پنل', callback_data: CallbackData.adminHome() }]);
  return { inline_keyboard: rows };
}

export function adminSettingKeyboard(): InlineKeyboardMarkup {
  return {
    inline_keyboard: [
      [{ text: '✖ انصراف', callback_data: CallbackData.adminSettings() }],
      [
        {
          text: '🔙 بازگشت به تنظیمات',
          callback_data: CallbackData.adminSettings(),
        },
      ],
    ],
  };
}

export function adminResetKeyboard(summary: ResetPreview): InlineKeyboardMarkup {
  const rows: InlineKeyboardMarkup['inline_keyboard'] = [];
  if (summary.activeMatches === 0) {
    rows.push([{ text: '⚠️ ادامه و تأیید', callback_data: CallbackData.adminResetConfirm() }]);
  }
  rows.push([{ text: '🔙 بازگشت به پنل', callback_data: CallbackData.adminHome() }]);
  return { inline_keyboard: rows };
}

export function adminResetConfirmKeyboard(): InlineKeyboardMarkup {
  return {
    inline_keyboard: [[{ text: '🔙 بازگشت به پنل', callback_data: CallbackData.adminHome() }]],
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
