import { BRAND_NAME, BRAND_TAGLINE } from '../brand.js';
import {
  GAME_ICON,
  GAME_NAME_UPPER,
  SHARDS_PER_MATCH,
  SHARD_SYMBOL,
  TEAM_SIZE,
} from '../game/constants.js';
import { levelFromXp, progressBar, winRate } from '../game/progression.js';
import type { MembershipSettings } from '../services/config-service.js';
import type { PlayerProfile } from '../services/user-service.js';
import { escapeHtml, safeDisplayName } from '../shared/html.js';

export function renderWelcome(name: string, profile: PlayerProfile | null): string {
  const levelLine = profile
    ? `⭐ Level <b>${profile.profile.level}</b> · ✨ <b>${profile.profile.xp}</b> XP`
    : null;
  return [
    `${GAME_ICON} <b>${GAME_NAME_UPPER}</b>`,
    `<i>${BRAND_TAGLINE}</i>`,
    '',
    `Welcome, <b>${safeDisplayName(name)}</b>.`,
    'Draft five cards. Bid with ◆. Win in five deterministic rounds.',
    '',
    `◆ <b>${SHARDS_PER_MATCH} Shards</b> per match`,
    `🃏 <b>${TEAM_SIZE} Cards</b> per team`,
    '⚔️ <b>5 Rounds</b> · no RNG',
    ...(levelLine ? ['', levelLine] : []),
    '',
    '<i>Open a group, then use /duel to play.</i>',
  ].join('\n');
}

export function renderHelp(): string {
  return [
    `${GAME_ICON} <b>HOW TO PLAY</b>`,
    `<i>${BRAND_NAME} · Arena Guide</i>`,
    '',
    '<b>1 · Enter</b>',
    'Use /duel or /fight in a group. Accept a challenge, or tap ⚡ QUICK MATCH.',
    '',
    '<b>2 · Draft</b>',
    `Each player gets <b>${SHARDS_PER_MATCH} ${SHARD_SYMBOL}</b>. Claim cards or win live auctions. Build a <b>${TEAM_SIZE}-card</b> team.`,
    '',
    '<b>3 · Battle</b>',
    'Five rounds: Balanced, Power, Stamina, Agility, Finale. Scores are deterministic; Stamina wins exact score ties.',
    'Most round points wins. Aggregate score breaks a points tie. An exact tie is a draw.',
    '',
    '<b>Progression</b>',
    '⭐ Victory 100 XP · Defeat 40 XP · Draw 60 XP.',
    '🏅 Competitive rating starts at 1000 and updates once per completed match.',
    '',
    '<b>Good to know</b>',
    '🃏 Cards exist only inside their match.',
    '◆ Unused shards vanish at the end.',
    '🔒 No permanent card ownership.',
    '',
    '<i>Commands: /duel · /fight · /profile · /rank · /history · /help</i>',
  ].join('\n');
}

export function renderProfile(profile: PlayerProfile): string {
  const name = [profile.user.first_name, profile.user.last_name ?? '']
    .filter(Boolean)
    .join(' ')
    .trim();
  const level = levelFromXp(profile.profile.xp);
  const rate = winRate(profile.profile.wins, profile.profile.matches_played);
  const joined = new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(profile.user.created_at);
  return [
    '🏆 <b>PLAYER PROFILE</b>',
    `<i>${BRAND_NAME} · Duelist Record</i>`,
    '',
    `👤 <b>${safeDisplayName(name)}</b>`,
    profile.user.username ? `🔗 @${escapeHtml(profile.user.username)}` : '<i>Private duelist</i>',
    '',
    `⭐ Level <b>${level.level}</b> · ✨ <b>${profile.profile.xp}</b> XP`,
    `${progressBar(level.xpIntoLevel, level.xpForNextLevel)} ${level.xpIntoLevel}/${level.xpForNextLevel} XP`,
    `🏅 Rating <b>${profile.profile.rating}</b>`,
    '',
    `⚔️ Matches <b>${profile.profile.matches_played}</b> · Win rate <b>${rate}%</b>`,
    `🟢 Wins <b>${profile.profile.wins}</b> · 🔴 Losses <b>${profile.profile.losses}</b> · ⚪️ Draws <b>${profile.profile.draws}</b>`,
    `🔥 Current streak <b>${profile.profile.current_streak}</b> · Best <b>${profile.profile.best_streak}</b>`,
    '',
    `📅 Member since <b>${joined}</b>`,
    '',
    '<i>Your record is permanent. Cards are not.</i>',
  ].join('\n');
}

export function renderMembershipRequired(settings: MembershipSettings): string {
  return [
    '🛡 <b>MEMBERS ONLY</b>',
    `<i>${BRAND_NAME} · Arena Access</i>`,
    '',
    'Duels are reserved for arena members.',
    '',
    'Join the channel, then tap <b>Verify Membership</b>.',
    '',
    ...(settings.inviteUrl ? [`<i>Channel: ${escapeHtml(settings.inviteUrl)}</i>`] : []),
  ].join('\n');
}

export function renderMembershipVerified(name: string): string {
  return [
    '✅ <b>ACCESS VERIFIED</b>',
    `<i>${BRAND_NAME} · Arena Access</i>`,
    '',
    `Access confirmed for <b>${safeDisplayName(name)}</b>.`,
    '',
    '<i>Use /duel in a group to start a match.</i>',
  ].join('\n');
}

export function renderGroupStart(name: string): string {
  return [
    `${GAME_ICON} <b>${GAME_NAME_UPPER}</b>`,
    `<i>${BRAND_TAGLINE} · Group Arena</i>`,
    '',
    `<b>${safeDisplayName(name)}</b>, the arena is ready.`,
    'Use /duel or /fight to open a challenge.',
    '',
    `◆ <b>${SHARDS_PER_MATCH} Shards</b> · 🃏 <b>${TEAM_SIZE} Cards</b> · ⚔️ <b>5 Rounds</b>`,
  ].join('\n');
}

export function renderPrivateDuel(botUsername: string | null): string {
  const addLine = botUsername
    ? `Add me to a group with the button below, then use <code>/duel</code> or <code>/fight</code>.`
    : `Add ${BRAND_NAME} to a group, then use <code>/duel</code> or <code>/fight</code>.`;
  return [
    '⚔️ <b>DUELS LIVE IN GROUPS</b>',
    `<i>${BRAND_NAME} · Group Arena</i>`,
    '',
    'Challenges need a crowd. ' + addLine,
    '',
    `◆ <b>${SHARDS_PER_MATCH} Shards</b> · 🃏 <b>${TEAM_SIZE} Cards</b> · ⚔️ <b>One victor</b>`,
    '',
    '<i>Use /help to read the arena guide.</i>',
  ].join('\n');
}

export function renderGroupOnly(): string {
  return [
    '💬 <b>GROUP ARENA ONLY</b>',
    '',
    'Duel lobbies can only be created inside a group.',
    'Use /duel or /fight in a group chat.',
  ].join('\n');
}

export function renderSupport(username: string | null): string {
  return username
    ? `🛟 <b>SUPPORT</b>\n\nNeed help? Contact @${escapeHtml(username)}.`
    : '🛟 <b>SUPPORT</b>\n\nSupport contact is not configured yet.';
}

export function renderError(message: string): string {
  return [`⚠️ <b>HEADS UP</b>`, '', escapeHtml(message)].join('\n');
}
