/**
 * Central brand copy for the bot, its channels, and its archive.
 * Keep every user-visible instance name here so a future rename is one edit.
 */
export const BRAND_NAME = 'Infinity War';
export const BRAND_NAME_UPPER = 'INFINITY WAR';
export const BRAND_ICON = '♾️';
export const BRAND_HASHTAG = '#INFINITYWAR';
export const BRAND_TAGLINE = 'Deterministic Card Battles · Telegram Arena';

export const BOT_DISPLAY_NAME = `${BRAND_ICON} ${BRAND_NAME}`;

export const BOT_SHORT_DESCRIPTION = 'کارت بجنگ، شارد خرج کن، پنج راند قطعی را ببر.';

export const BOT_DESCRIPTION = [
  `${BRAND_ICON} ${BRAND_NAME}`,
  'آرنای نبرد کارت‌ها در تلگرام.',
  '',
  '• هر مسابقه ۵ راند قطعی دارد؛ خبری از شانس نیست.',
  '• با شارد کارت بخر یا در مزایده ببر.',
  '• رتبه، تاریخچه و پروفایل دائمی؛ کارت‌ها فقط داخل مسابقه.',
  '',
  'برای شروع، ربات را به یک گروه اضافه کنید و /duel بزنید.',
].join('\n');

export const ARCHIVE_CHANNEL_TITLE = `${BRAND_ICON} ${BRAND_NAME} · Archive`;
export const ARCHIVE_CHANNEL_DESCRIPTION = 'آرشیو رسمی کارت‌های Infinity War';

export const UPLOAD_GROUP_TITLE = `${BRAND_ICON} ${BRAND_NAME} · Upload`;
export const UPLOAD_GROUP_DESCRIPTION =
  'اینفوگرافی کارت را بفرستید، روی تصویر ریپلای کنید و /ucard بزنید.';

export const PUBLIC_COMMANDS = [
  { command: 'start', description: 'Enter the arena' },
  { command: 'duel', description: 'Open a duel challenge in this group' },
  { command: 'fight', description: 'Open a duel challenge in this group' },
  { command: 'profile', description: 'View your duelist profile' },
  { command: 'rank', description: 'View the leaderboard' },
  { command: 'history', description: 'View your match history' },
  { command: 'help', description: 'Read the arena guide' },
] as const;
