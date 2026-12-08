import { GAME_ICON, SHARDS_PER_MATCH, SHARD_SYMBOL, TEAM_SIZE } from '../game/constants.js';
import { levelFromXp, progressBar, winRate } from '../game/progression.js';
import type { MembershipSettings } from '../services/config-service.js';
import type { PlayerProfile } from '../services/user-service.js';
import { escapeHtml, safeDisplayName } from '../shared/html.js';

export function renderWelcome(name: string, profile: PlayerProfile | null): string {
  const levelLine = profile
    ? `⭐ Level <b>${profile.profile.level}</b> · ✨ <b>${profile.profile.xp}</b> XP`
    : null;
  return [
    `${GAME_ICON} <b>SUPER NOVA</b>`,
    '<i>Anime Card Battles · Telegram Arena</i>',
    '',
    `Welcome, <b>${safeDisplayName(name)}</b>.`,
    'Step into the arena, outbid your rivals, and assemble a team worthy of legend.',
    '',
    `◆ <b>${SHARDS_PER_MATCH} Shards</b> per duel`,
    `🃏 <b>${TEAM_SIZE} Cards</b> per match`,
    '⚔️ <b>One victor</b>',
    ...(levelLine ? ['', levelLine] : []),
    '',
    '<i>Add me to a group and use /duel to begin.</i>',
  ].join('\n');
}

export function renderHelp(): string {
  return [
    `${GAME_ICON} <b>HOW TO PLAY</b>`,
    '<i>Super Nova · Arena Guide</i>',
    '',
    '<b>1 · Enter the arena</b>',
    'Use /duel or /fight in a group. Another duelist accepts your challenge, or tap ⚡ QUICK MATCH to find one automatically.',
    '',
    '<b>2 · Build your team</b>',
    `Each duelist receives <b>${SHARDS_PER_MATCH} ${SHARD_SYMBOL}</b>. Anime cards appear one by one; claim them or outbid your rival in live auctions. Every team is built from <b>${TEAM_SIZE} cards</b>.`,
    '',
    '<b>3 · Fight with skill</b>',
    'Battles are deterministic. Five rounds: Balanced, Power, Stamina, Agility, and Finale. Stamina also wins exact score ties.',
    'Higher round points win. Aggregate combat score breaks a points tie. An exact tie is an official draw.',
    '',
    '<b>Progression</b>',
    '⭐ Victory 100 XP · Defeat 40 XP · Draw 60 XP.',
    '🏅 Competitive rating starts at 1000 and updates once per completed match.',
    '',
    '<b>Good to know</b>',
    '🃏 Cards exist only inside their match.',
    '◆ Unused shards vanish when the duel ends.',
    '🔒 Cards are never permanently owned by players.',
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
    '<i>Super Nova · Duelist Record</i>',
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
    '<i>Your legend is written one duel at a time.</i>',
  ].join('\n');
}

export function renderMembershipRequired(settings: MembershipSettings): string {
  return [
    '🛡 <b>MEMBERS ONLY</b>',
    '<i>Super Nova · Arena Access</i>',
    '',
    'Super Nova duels are reserved for members of our arena channel.',
    '',
    'Join the channel, then tap <b>Verify Membership</b> to unlock the arena.',
    '',
    ...(settings.inviteUrl ? [`<i>Channel: ${escapeHtml(settings.inviteUrl)}</i>`] : []),
  ].join('\n');
}

export function renderMembershipVerified(name: string): string {
  return [
    '✅ <b>ACCESS VERIFIED</b>',
    '<i>Super Nova · Arena Access</i>',
    '',
    `Welcome to the arena, <b>${safeDisplayName(name)}</b>.`,
    'Your membership is confirmed.',
    '',
    '<i>Use /duel in a group to start your first challenge.</i>',
  ].join('\n');
}

export function renderGroupStart(name: string): string {
  return [
    `${GAME_ICON} <b>SUPER NOVA</b>`,
    '<i>Anime Card Battles · Group Arena</i>',
    '',
    `<b>${safeDisplayName(name)}</b>, the arena is ready.`,
    'Use /duel or /fight to issue a challenge.',
    '',
    `◆ <b>${SHARDS_PER_MATCH} Shards</b> · 🃏 <b>${TEAM_SIZE} Cards</b> · ⚔️ <b>One victor</b>`,
  ].join('\n');
}

export function renderPrivateDuel(botUsername: string | null): string {
  const addLine = botUsername
    ? `Add me to a group with the button below, then use <code>/duel</code> or <code>/fight</code>.`
    : 'Add Super Nova to a group, then use <code>/duel</code> or <code>/fight</code>.';
  return [
    '⚔️ <b>DUELS LIVE IN GROUPS</b>',
    '<i>Super Nova · Group Arena</i>',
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
