import type { CardPage, DuplicateMatch } from '../services/card-service.js';
import type { BattleReport } from '../game/battle-report.js';
import type { HistoryPage } from '../services/history-service.js';
import type { UploadSettings } from '../services/config-service.js';
import type { AdminStats } from '../services/stats-service.js';
import type { AdminActionLog, AdminEntry } from '../services/permission-service.js';
import type { CardRow, UploadSessionRow } from '../database/types.js';
import type { PurgeResult, UploaderDetail, UploaderSummary } from '../services/uploader-service.js';
import type { RoleCode } from '../services/permission-service.js';
import { escapeHtml, truncate } from '../shared/html.js';

function faDate(value: Date): string {
  try {
    return new Intl.DateTimeFormat('fa-IR', {
      dateStyle: 'short',
      timeStyle: 'short',
      timeZone: 'UTC',
    }).format(value);
  } catch {
    return value.toISOString().slice(0, 16).replace('T', ' ');
  }
}

function statLine(power: number, stamina: number, agility: number): string {
  return `⚡ قدرت <b>${power}</b> · 🛡️ استقامت <b>${stamina}</b> · 🌀 چابکی <b>${agility}</b>`;
}

function archiveLink(card: CardRow): string | null {
  const chatId = String(card.archived_chat_id);
  if (!chatId.startsWith('-100')) return null;
  return `https://t.me/c/${chatId.slice(4)}/${card.archived_message_id}`;
}

export function renderAdminHome(name: string, roleTitle: string): string {
  return [
    '💫 <b>پنل مدیریت سوپر نوا</b>',
    '<i>مرکز فرماندهی محتوا و بازیکنان</i>',
    '',
    `سلام <b>${escapeHtml(name)}</b> 👋`,
    `نقش شما: <b>${escapeHtml(roleTitle)}</b>`,
    '',
    'از دکمه‌های زیر بخش موردنظر را انتخاب کنید.',
  ].join('\n');
}

export function renderNoAdminAccess(): string {
  return ['⛔️ <b>دسترسی غیرمجاز</b>', '', 'شما اجازه ورود به پنل مدیریت را ندارید.'].join('\n');
}

export function renderCardsPage(page: CardPage): string {
  const totalPages = Math.max(1, Math.ceil(page.total / page.pageSize));
  const lines = page.cards.map(
    (card) =>
      `#${card.id} · <b>${escapeHtml(card.name)}</b>\n${statLine(card.power, card.stamina, card.agility)}`,
  );
  return [
    '🃏 <b>مدیریت کارت‌ها</b>',
    `صفحه <b>${page.page + 1}</b> از <b>${totalPages}</b> · مجموع: <b>${page.total}</b>`,
    '',
    ...(lines.length > 0 ? lines : ['<i>هنوز کارتی ثبت نشده است.</i>']),
  ].join('\n');
}

export function renderCardDetail(card: CardRow): string {
  const link = archiveLink(card);
  return [
    `🃏 <b>کارت #${card.id}</b>`,
    '',
    `نام: <b>${escapeHtml(card.name)}</b>`,
    statLine(card.power, card.stamina, card.agility),
    `وضعیت: <b>${card.is_active ? '✅ فعال' : '⛔️ غیرفعال'}</b>`,
    '',
    `📅 ثبت: ${faDate(card.created_at)}`,
    `🆔 شناسه یکتای تصویر: <code>${escapeHtml(truncate(card.image_file_unique_id, 32))}</code>`,
    ...(link ? [`🔗 <a href="${link}">مشاهده تصویر آرشیو</a>`] : []),
  ].join('\n');
}

export function renderUploadHelp(settings: UploadSettings): string {
  const status = settings.enabled
    ? '✅ آپلود فعال است.'
    : '⚠️ آپلود غیرفعال است: گروه آپلود یا کانال آرشیو در تنظیمات مشخص نشده است.';
  return [
    '📤 <b>آپلود کارت جدید</b>',
    '',
    status,
    '',
    '<b>روش اول</b>',
    'عکس کاراکتر را در گروه آپلود بفرستید، روی همان عکس ریپلای کنید و <code>/ucard</code> بفرستید.',
    '',
    '<b>روش دوم</b>',
    'عکس را با کپشن <code>/ucard</code> ارسال کنید.',
    '',
    'سپس ویزارد فارسی آغاز می‌شود و نام، قدرت، استقامت و چابکی را می‌پرسد.',
    '',
    '🛡 فقط مدیران مجاز می‌توانند کارت آپلود کنند.',
  ].join('\n');
}

export function renderUploadWizard(session: UploadSessionRow): string {
  const steps = ['name', 'power', 'stamina', 'agility'];
  const stepIndex = steps.indexOf(session.step);
  const progress = stepIndex >= 0 ? `مرحله ${stepIndex + 1} از 4` : 'مرحله نهایی';
  const prompts: Record<string, string> = {
    name: '📝 <b>نام کاراکتر</b> را ارسال کنید. (۲ تا ۸۰ نویسه)',
    power: '⚡ <b>قدرت</b> را به صورت عددی بین ۱ تا ۱۰۰ ارسال کنید.',
    stamina: '🛡️ <b>استقامت</b> را به صورت عددی بین ۱ تا ۱۰۰ ارسال کنید.',
    agility: '🌀 <b>چابکی</b> را به صورت عددی بین ۱ تا ۱۰۰ ارسال کنید.',
  };
  return [
    '📤 <b>آپلود کارت جدید</b>',
    `<i>${progress}</i>`,
    '',
    `🃏 نام: <b>${session.name ? escapeHtml(session.name) : '—'}</b>`,
    `⚡ قدرت: <b>${session.power ?? '—'}</b>`,
    `🛡️ استقامت: <b>${session.stamina ?? '—'}</b>`,
    `🌀 چابکی: <b>${session.agility ?? '—'}</b>`,
    '',
    prompts[session.step] ?? 'اطلاعات را تکمیل کنید.',
    '',
    '<i>برای لغو، از دکمه زیر استفاده کنید.</i>',
  ].join('\n');
}

export function renderUploadConfirm(
  session: UploadSessionRow,
  nextCardId: number,
  duplicates: DuplicateMatch[],
): string {
  const duplicateLines =
    duplicates.length > 0
      ? [
          '',
          '⚠️ <b>هشدار کارت تکراری</b>',
          'این کارت با موارد زیر تشابه دارد:',
          ...duplicates.map((duplicate) => {
            const reasons = duplicate.reasons
              .map((reason) => (reason === 'name' ? 'نام یکسان' : 'تصویر یکسان'))
              .join(' + ');
            return `#${duplicate.card.id} · <b>${escapeHtml(duplicate.card.name)}</b> (${reasons})`;
          }),
          '',
          '<i>اگر مطمئن هستید، دکمه «ثبت با وجود تکرار» را بزنید.</i>',
        ]
      : [];
  return [
    '🃏 <b>پیش‌نمایش کارت</b>',
    '',
    `شناسه بعدی: <b>#${nextCardId}</b>`,
    `نام: <b>${escapeHtml(session.name ?? '—')}</b>`,
    `⚡ قدرت: <b>${session.power ?? 0}</b>`,
    `🛡️ استقامت: <b>${session.stamina ?? 0}</b>`,
    `🌀 چابکی: <b>${session.agility ?? 0}</b>`,
    ...duplicateLines,
    '',
    '🛡 فقط پس از تأیید شما، کارت در پایگاه داده ثبت می‌شود.',
  ].join('\n');
}

export function renderDuplicatePhotoCaption(duplicate: DuplicateMatch): string {
  return [
    `⚠️ <b>کارت مشابه #${duplicate.card.id}</b>`,
    `<b>${escapeHtml(duplicate.card.name)}</b>`,
    statLine(duplicate.card.power, duplicate.card.stamina, duplicate.card.agility),
  ].join('\n');
}

export function renderUploadSuccess(card: CardRow): string {
  return [
    '✅ <b>کارت با موفقیت ثبت شد</b>',
    '',
    `🃏 شناسه: <b>#${card.id}</b>`,
    `نام: <b>${escapeHtml(card.name)}</b>`,
    statLine(card.power, card.stamina, card.agility),
    '',
    '🖼 تصویر در کانال آرشیو ذخیره شد.',
  ].join('\n');
}

export function renderUploadCancelled(): string {
  return [
    '✖ <b>آپلود لغو شد</b>',
    '',
    'هیچ کارتی ثبت نشد. می‌توانید فرآیند را از ابتدا آغاز کنید.',
  ].join('\n');
}

export function renderUploadFailed(message: string): string {
  return [
    '⚠️ <b>خطا در ثبت کارت</b>',
    '',
    escapeHtml(message),
    '',
    'تصویر آرشیو شده حذف شد. لطفاً دوباره تلاش کنید.',
  ].join('\n');
}

export function renderAdminStats(stats: AdminStats): string {
  return [
    '📊 <b>آمار سوپر نوا</b>',
    '',
    `👥 بازیکنان: <b>${stats.users}</b> · امروز: <b>+${stats.usersToday}</b>`,
    `🃏 کارت‌ها: <b>${stats.cards}</b> · امروز: <b>+${stats.cardsToday}</b>`,
    `⚔️ مسابقات: <b>${stats.matches}</b> · امروز: <b>+${stats.matchesToday}</b>`,
    `🔥 مسابقات فعال: <b>${stats.activeMatches}</b>`,
    `⚡ بازیکنان در صف: <b>${stats.queuedPlayers}</b>`,
    `👑 مدیران: <b>${stats.admins}</b>`,
    '',
    `<i>به‌روزرسانی: ${faDate(new Date())}</i>`,
  ].join('\n');
}

export function renderAdmins(entries: AdminEntry[]): string {
  const lines = entries.map((entry) => {
    const role = entry.roles.includes('owner') ? '👑 مالک' : '🛡 مدیر';
    return `${role} · <b>${escapeHtml(entry.firstName)}</b>${entry.username ? ` (@${escapeHtml(entry.username)})` : ''}\n<code>${entry.userId}</code>`;
  });
  return [
    '👥 <b>مدیران ربات</b>',
    '',
    ...(lines.length > 0 ? lines : ['<i>مدیری ثبت نشده است.</i>']),
    '',
    '<i>فقط مالک می‌تواند مدیران را مدیریت کند.</i>',
  ].join('\n');
}

export function renderAddAdminPrompt(): string {
  return [
    '➕ <b>افزودن مدیر</b>',
    '',
    'شناسه عددی تلگرام کاربر را ارسال کنید.',
    'کاربر باید قبلاً ربات را با /start استارت کرده باشد.',
    '',
    '<i>برای انصراف از دکمه زیر استفاده کنید.</i>',
  ].join('\n');
}

export function renderAddAdminSuccess(entry: AdminEntry): string {
  return [
    '✅ <b>مدیر اضافه شد</b>',
    '',
    `👤 <b>${escapeHtml(entry.firstName)}</b>`,
    `🆔 <code>${entry.userId}</code>`,
  ].join('\n');
}

export function renderRemoveAdminConfirm(entry: AdminEntry): string {
  return [
    '⚠️ <b>تأیید حذف مدیر</b>',
    '',
    `آیا از حذف <b>${escapeHtml(entry.firstName)}</b> مطمئن هستید؟`,
    `🆔 <code>${entry.userId}</code>`,
    '',
    'این کاربر دیگر به پنل مدیریت دسترسی نخواهد داشت.',
  ].join('\n');
}

export function renderRemoveAdminSuccess(entry: AdminEntry): string {
  return [
    '✅ <b>مدیر حذف شد</b>',
    '',
    `<b>${escapeHtml(entry.firstName)}</b> دیگر دسترسی مدیریت ندارد.`,
  ].join('\n');
}

export function renderCardEditPrompt(
  card: CardRow,
  field: 'name' | 'power' | 'stamina' | 'agility',
): string {
  const labels = {
    name: 'نام کاراکتر',
    power: 'قدرت',
    stamina: 'استقامت',
    agility: 'چابکی',
  } as const;
  return [
    '✏️ <b>ویرایش کارت</b>',
    '',
    `🃏 کارت #${card.id} · <b>${escapeHtml(card.name)}</b>`,
    '',
    `مقدار جدید <b>${labels[field]}</b> را ارسال کنید.`,
    field === 'name'
      ? 'نام باید بین ۲ تا ۸۰ نویسه باشد.'
      : 'مقدار باید عدد صحیح بین ۱ تا ۱۰۰ باشد.',
    '',
    '<i>برای انصراف از دکمه زیر استفاده کنید.</i>',
  ].join('\n');
}

export function renderCardEditSuccess(card: CardRow): string {
  return [
    '✅ <b>کارت بروزرسانی شد</b>',
    '',
    `🃏 #${card.id} · <b>${escapeHtml(card.name)}</b>`,
    statLine(card.power, card.stamina, card.agility),
    `وضعیت: <b>${card.is_active ? '✅ فعال' : '⛔️ غیرفعال'}</b>`,
    '',
    '<i>این تغییر روی snapshot مسابقات قبلی اثری ندارد.</i>',
  ].join('\n');
}

export function renderAdminMatches(page: HistoryPage): string {
  const lines = page.entries.map((entry) => {
    const outcome =
      entry.rawOutcome === 'draw'
        ? 'تساوی'
        : entry.rawOutcome === 'challenger_win'
          ? `برد ${entry.challengerName}`
          : `برد ${entry.opponentName}`;
    return `#${entry.resultId} · ${escapeHtml(entry.challengerName)} vs ${escapeHtml(entry.opponentName)}\n  ${escapeHtml(outcome)} · ${entry.challengerPoints}–${entry.opponentPoints} · ${faDate(entry.finalizedAt)}`;
  });
  return [
    '🗂 <b>تاریخچه مسابقات کامل‌شده</b>',
    `صفحه <b>${page.page + 1}</b> از <b>${page.totalPages}</b> · مجموع: <b>${page.total}</b>`,
    '',
    ...(lines.length > 0 ? lines : ['<i>هنوز مسابقه‌ای کامل نشده است.</i>']),
  ].join('\n');
}

export function renderAdminMatchDetail(report: BattleReport): string {
  const winner =
    report.winnerUserId === null
      ? 'تساوی'
      : report.winnerUserId === report.challenger.id
        ? report.challenger.name
        : report.opponent.name;
  const teams = (player: typeof report.challenger): string[] => [
    `<b>${escapeHtml(player.name)}</b> — ${player.points} امتیاز · امتیاز تجمعی ${player.score}`,
    ...player.cards
      .slice()
      .sort((left, right) => left.slot - right.slot)
      .map(
        (card) =>
          `${card.slot}. ${escapeHtml(card.name)} · ⚡${card.power} 🛡️${card.stamina} 🏃${card.agility}`,
      ),
  ];
  const rounds = report.rounds.map((round) => {
    const mark =
      round.winnerUserId === null
        ? '🤝'
        : round.winnerUserId === report.challenger.id
          ? '🔴'
          : '🔵';
    const staminaTie =
      round.winnerUserId !== null && round.challengerScore === round.opponentScore ? ' 🛡️' : '';
    return `R${round.round} ${round.profileIcon} ${round.challengerScore}–${round.opponentScore} ${mark}${staminaTie} · ${round.challengerPoints}–${round.opponentPoints}`;
  });
  return [
    `🏁 <b>نتیجه مسابقه #${report.matchId}</b>`,
    `برنده: <b>${escapeHtml(winner)}</b> · Ruleset v${report.rulesetVersion}`,
    `⏱ ${faDate(report.finalizedAt)}`,
    '',
    ...teams(report.challenger),
    '',
    ...teams(report.opponent),
    '',
    '━━━━━━━━━━━━━━',
    ...rounds,
    '',
    `📈 ${escapeHtml(report.challenger.name)}: ${report.challenger.ratingChange >= 0 ? '+' : ''}${report.challenger.ratingChange} · +${report.challenger.xpAwarded} XP`,
    `📈 ${escapeHtml(report.opponent.name)}: ${report.opponent.ratingChange >= 0 ? '+' : ''}${report.opponent.ratingChange} · +${report.opponent.xpAwarded} XP`,
  ].join('\n');
}

export function renderSearchPrompt(): string {
  return [
    '🔎 <b>جستجوی کارت</b>',
    '',
    'بخشی از نام کاراکتر را ارسال کنید.',
    '',
    '<i>حداکثر ۱۰ نتیجه نمایش داده می‌شود.</i>',
  ].join('\n');
}

export function renderSearchResults(query: string, cards: CardRow[]): string {
  const lines = cards.map(
    (card) =>
      `#${card.id} · <b>${escapeHtml(card.name)}</b>\n${statLine(card.power, card.stamina, card.agility)}`,
  );
  return [
    '🔎 <b>نتایج جستجو</b>',
    `عبارت: <b>${escapeHtml(query)}</b>`,
    '',
    ...(lines.length > 0 ? lines : ['<i>کارتی با این نام پیدا نشد.</i>']),
  ].join('\n');
}

function roleLabels(roles: RoleCode[]): string {
  if (roles.length === 0) return 'بدون نقش';
  return roles
    .map((role) => (role === 'owner' ? '👑 مالک' : role === 'admin' ? '🛡 مدیر' : '🏷 آپلودر'))
    .join(' · ');
}

function uploaderName(detail: UploaderSummary): string {
  return (
    [detail.user.first_name, detail.user.last_name ?? ''].filter(Boolean).join(' ').trim() ||
    'Duelist'
  );
}

export function renderUploaders(entries: UploaderSummary[]): string {
  const lines = entries.map((entry) => {
    const username = entry.user.username
      ? `@${escapeHtml(entry.user.username)}`
      : 'بدون نام‌کاربری';
    return [
      `👤 <b>${escapeHtml(uploaderName(entry))}</b> · ${username}`,
      `🆔 <code>${entry.user.telegram_id}</code> · ${roleLabels(entry.roles)}`,
      `🃏 ${entry.totalCards} کارت · ✅ ${entry.activeCards} فعال`,
    ].join('\n');
  });
  return [
    '👥 <b>مدیریت آپلودرها</b>',
    `تعداد: <b>${entries.length}</b>`,
    '',
    ...(lines.length > 0 ? lines : ['<i>هنوز آپلودری ثبت نشده است.</i>']),
    '',
    '<i>آپلودرها فقط در گروه آپلود به <code>/ucard</code> دسترسی دارند.</i>',
  ].join('\n');
}

export function renderUploaderDetail(detail: UploaderDetail): string {
  const username = detail.user.username ? `@${escapeHtml(detail.user.username)}` : '—';
  return [
    `👤 <b>${escapeHtml(uploaderName(detail))}</b>`,
    `🔗 ${username} · 🆔 <code>${detail.user.telegram_id}</code>`,
    `نقش‌ها: ${roleLabels(detail.roles)}`,
    '',
    `🃏 کل کارت‌ها: <b>${detail.totalCards}</b>`,
    `✅ فعال: <b>${detail.activeCards}</b> · ⛔️ غیرفعال: <b>${detail.inactiveCards}</b>`,
    `🗂 استفاده‌شده در مسابقات: <b>${detail.usedCards}</b>`,
    '',
    detail.hasUploaderRole
      ? '<i>این کاربر اکنون اجازه آپلود کارت دارد.</i>'
      : '<i>نقش آپلودر حذف شده؛ کارت‌های باقی‌مانده همچنان قابل مدیریت‌اند.</i>',
  ].join('\n');
}

export function renderUploaderAddPrompt(): string {
  return [
    '➕ <b>افزودن آپلودر</b>',
    '',
    'شناسه عددی، @نام‌کاربری، یا هر دو را ارسال کنید.',
    'مثال: <code>123456789</code> یا <code>@username</code>',
    '',
    'کاربر باید قبلاً ربات را با /start استارت کرده باشد.',
    '',
    '<i>برای انصراف از دکمه زیر استفاده کنید.</i>',
  ].join('\n');
}

export function renderUploaderAddConfirm(detail: UploaderDetail): string {
  return [
    '👤 <b>تأیید افزودن آپلودر</b>',
    '',
    `نام: <b>${escapeHtml(uploaderName(detail))}</b>`,
    `نام‌کاربری: ${detail.user.username ? `@${escapeHtml(detail.user.username)}` : '—'}`,
    `شناسه: <code>${detail.user.telegram_id}</code>`,
    `نقش فعلی: ${roleLabels(detail.roles)}`,
    `کارت‌های فعلی: <b>${detail.totalCards}</b>`,
    '',
    'با تأیید، نقش <b>آپلودر</b> به این کاربر داده می‌شود.',
  ].join('\n');
}

export function renderUploaderRemoveConfirm(detail: UploaderDetail): string {
  return [
    '⚠️ <b>حذف نقش آپلودر</b>',
    '',
    `کاربر: <b>${escapeHtml(uploaderName(detail))}</b>`,
    `🆔 <code>${detail.user.telegram_id}</code>`,
    '',
    'نقش آپلودر حذف می‌شود؛ نقش‌های Owner/Admin و کارت‌های آپلودشده حفظ می‌شوند.',
    'برای پاک‌سازی کارت‌ها از گزینه جداگانه استفاده کنید.',
  ].join('\n');
}

export function renderUploaderPurgeConfirm(detail: UploaderDetail): string {
  const deletable = Math.max(0, detail.totalCards - detail.usedCards);
  return [
    '⚠️ <b>پاک‌سازی کارت‌های آپلودر</b>',
    '',
    `کاربر: <b>${escapeHtml(uploaderName(detail))}</b>`,
    `🃏 کل کارت‌ها: <b>${detail.totalCards}</b>`,
    `🗂 استفاده‌شده در تاریخچه/مسابقات: <b>${detail.usedCards}</b>`,
    `🗑 قابل حذف کامل: <b>${deletable}</b>`,
    `⛔️ کارت‌های تاریخی فقط غیرفعال می‌شوند: <b>${detail.usedCards}</b>`,
    '',
    'کارت‌های استفاده‌شده برای حفظ تاریخچه حذف نمی‌شوند و فقط از Draftهای آینده خارج می‌شوند.',
  ].join('\n');
}

export function renderUploaderPurgeResult(
  result: PurgeResult,
  detail: UploaderDetail | null,
): string {
  return [
    '✅ <b>پاک‌سازی انجام شد</b>',
    '',
    `🗑 حذف کامل: <b>${result.deletedCards}</b>`,
    `⛔️ غیرفعال‌شده: <b>${result.deactivatedCards}</b>`,
    `🃏 مجموع بررسی‌شده: <b>${result.totalCards}</b>`,
    '',
    ...(detail ? [`باقی‌مانده فعال: <b>${detail.activeCards}</b>`] : []),
  ].join('\n');
}

export function renderUploaderCardsPage(page: CardPage, detail: UploaderDetail): string {
  const totalPages = Math.max(1, Math.ceil(page.total / page.pageSize));
  const lines = page.cards.map(
    (card) =>
      `${card.is_active ? '🟢' : '⛔️'} #${card.id} · <b>${escapeHtml(card.name)}</b>\n${statLine(card.power, card.stamina, card.agility)}`,
  );
  return [
    `🃏 <b>کارت‌های ${escapeHtml(uploaderName(detail))}</b>`,
    `صفحه <b>${page.page + 1}</b> از <b>${totalPages}</b> · مجموع: <b>${page.total}</b>`,
    '',
    ...(lines.length > 0 ? lines : ['<i>کارتی برای این آپلودر وجود ندارد.</i>']),
  ].join('\n');
}

const ACTION_LABELS: Record<string, string> = {
  'card.upload.confirm': 'ثبت کارت جدید',
  'card.upload.cancel': 'لغو آپلود کارت',
  'admin.add': 'افزودن مدیر',
  'admin.remove': 'حذف مدیر',
  'uploader.add': 'افزودن آپلودر',
  'uploader.remove': 'حذف آپلودر',
  'uploader.cards.purge': 'پاک‌سازی کارت‌های آپلودر',
};

export function renderAdminLogs(entries: AdminActionLog[]): string {
  const lines = entries.map((entry) => {
    const label = ACTION_LABELS[entry.action] ?? entry.action;
    const target = entry.targetId ? ` · هدف: <code>${escapeHtml(entry.targetId)}</code>` : '';
    return `• <b>${escapeHtml(label)}</b> — ${faDate(entry.createdAt)}${target}\n  <i>توسط <code>${entry.actorId}</code></i>`;
  });
  return [
    '🧾 <b>گزارش اقدامات مدیریتی</b>',
    '',
    ...(lines.length > 0 ? lines : ['<i>هنوز اقدامی ثبت نشده است.</i>']),
  ].join('\n');
}
