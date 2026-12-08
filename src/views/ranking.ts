import { BRAND_NAME } from '../brand.js';
import type { LeaderboardPage } from '../services/ranking-service.js';
import { escapeHtml, truncate } from '../shared/html.js';

function medal(rank: number): string {
  if (rank === 1) return '🥇';
  if (rank === 2) return '🥈';
  if (rank === 3) return '🥉';
  return `#${rank}`;
}

export function renderLeaderboard(page: LeaderboardPage, viewerId: number | null): string {
  const lines = page.entries.map((entry) => {
    const marker = entry.userId === viewerId ? ' ⬅️' : '';
    return [
      `${medal(entry.rank)} <b>${escapeHtml(truncate(entry.name, 24))}</b>${marker}`,
      `   ⭐ Lv ${entry.level} · 🏅 ${entry.rating} · ${entry.wins}W / ${entry.matchesPlayed}M`,
    ].join('\n');
  });

  return [
    '🏆 <b>COMPETITIVE RANKING</b>',
    `<i>${BRAND_NAME} · Page ${page.page + 1} of ${page.totalPages} · ${page.total} duelists</i>`,
    '',
    ...(lines.length > 0 ? lines : ['<i>No ranked players yet.</i>']),
    '',
    '<i>Sorted by rating, wins, XP, then player ID.</i>',
  ].join('\n');
}
