import type { Database } from '../database/client.js';

export interface LeaderboardEntry {
  rank: number;
  userId: number;
  name: string;
  username: string | null;
  level: number;
  rating: number;
  wins: number;
  matchesPlayed: number;
}

export interface LeaderboardPage {
  entries: LeaderboardEntry[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

function nameOf(firstName: string, lastName: string | null): string {
  return [firstName, lastName ?? ''].filter(Boolean).join(' ').trim() || 'Duelist';
}

export class RankingService {
  constructor(private readonly db: Database) {}

  async getLeaderboard(page = 0, pageSize = 10): Promise<LeaderboardPage> {
    const safeSize = Math.min(20, Math.max(1, pageSize));
    const totalRow = await this.db
      .selectFrom('player_profiles')
      .select((eb) => eb.fn.countAll<number>().as('count'))
      .where('matches_played', '>', 0)
      .executeTakeFirst();
    const total = Number(totalRow?.count ?? 0);
    const totalPages = Math.max(1, Math.ceil(total / safeSize));
    const safePage = Math.min(Math.max(0, page), totalPages - 1);
    const rows = await this.db
      .selectFrom('player_profiles as p')
      .innerJoin('users as u', 'u.telegram_id', 'p.user_id')
      .select([
        'p.user_id',
        'p.level',
        'p.rating',
        'p.wins',
        'p.matches_played',
        'p.xp',
        'u.first_name',
        'u.last_name',
        'u.username',
      ])
      .where('p.matches_played', '>', 0)
      .orderBy('p.rating', 'desc')
      .orderBy('p.wins', 'desc')
      .orderBy('p.xp', 'desc')
      .orderBy('p.user_id', 'asc')
      .limit(safeSize)
      .offset(safePage * safeSize)
      .execute();

    return {
      entries: rows.map((row, index) => ({
        rank: safePage * safeSize + index + 1,
        userId: row.user_id,
        name: nameOf(row.first_name, row.last_name),
        username: row.username,
        level: row.level,
        rating: row.rating,
        wins: row.wins,
        matchesPlayed: row.matches_played,
      })),
      page: safePage,
      pageSize: safeSize,
      total,
      totalPages,
    };
  }
}
