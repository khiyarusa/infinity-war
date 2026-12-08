import type { Database } from '../database/client.js';

export interface BotStats {
  users: number;
  cards: number;
  activeCards: number;
  matches: number;
  activeMatches: number;
  queuedPlayers: number;
  admins: number;
  uploaders: number;
}

export interface AdminStats extends BotStats {
  usersToday: number;
  cardsToday: number;
  matchesToday: number;
}

function startOfTodayUtc(): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

export class StatsService {
  constructor(private readonly db: Database) {}

  async getStats(): Promise<AdminStats> {
    const start = startOfTodayUtc();
    const [
      users,
      cards,
      matches,
      activeMatches,
      queuedPlayers,
      admins,
      uploaders,
      activeCards,
      usersToday,
      cardsToday,
      matchesToday,
    ] = await Promise.all([
      this.count('users'),
      this.count('cards'),
      this.count('matches'),
      this.db
        .selectFrom('matches')
        .select((eb) => eb.fn.countAll<number>().as('count'))
        .where('state', 'in', [
          'WAITING_FOR_OPPONENT',
          'MATCH_ACCEPTED',
          'CARD_DRAFT',
          'READY_FOR_BATTLE',
          'PREPARING',
          'ACTIVE',
        ])
        .executeTakeFirst()
        .then((row) => Number(row?.count ?? 0)),
      this.count('matchmaking_queue'),
      this.db
        .selectFrom('user_roles as ur')
        .innerJoin('roles as r', 'r.id', 'ur.role_id')
        .select('ur.user_id')
        .where('r.code', 'in', ['owner', 'admin'])
        .execute()
        .then((rows) => new Set(rows.map((row) => row.user_id)).size),
      this.db
        .selectFrom('user_roles as ur')
        .innerJoin('roles as r', 'r.id', 'ur.role_id')
        .select('ur.user_id')
        .where('r.code', '=', 'uploader')
        .execute()
        .then((rows) => new Set(rows.map((row) => row.user_id)).size),
      this.db
        .selectFrom('cards')
        .select((eb) => eb.fn.countAll<number>().as('count'))
        .where('is_active', '=', 1)
        .executeTakeFirst()
        .then((row) => Number(row?.count ?? 0)),
      this.db
        .selectFrom('users')
        .select((eb) => eb.fn.countAll<number>().as('count'))
        .where('created_at', '>=', start)
        .executeTakeFirst()
        .then((row) => Number(row?.count ?? 0)),
      this.db
        .selectFrom('cards')
        .select((eb) => eb.fn.countAll<number>().as('count'))
        .where('created_at', '>=', start)
        .executeTakeFirst()
        .then((row) => Number(row?.count ?? 0)),
      this.db
        .selectFrom('matches')
        .select((eb) => eb.fn.countAll<number>().as('count'))
        .where('created_at', '>=', start)
        .executeTakeFirst()
        .then((row) => Number(row?.count ?? 0)),
    ]);

    return {
      users,
      cards,
      activeCards,
      matches,
      activeMatches,
      queuedPlayers,
      admins,
      uploaders,
      usersToday,
      cardsToday,
      matchesToday,
    };
  }

  private async count(table: 'users' | 'cards' | 'matches' | 'matchmaking_queue'): Promise<number> {
    const row = await this.db
      .selectFrom(table)
      .select((eb) => eb.fn.countAll<number>().as('count'))
      .executeTakeFirst();
    return Number(row?.count ?? 0);
  }
}
