import { sql } from 'kysely';
import type { Database } from '../database/client.js';
import type { ProfileRow, UserRow } from '../database/types.js';

export interface TelegramUserInput {
  id: number;
  username: string | null;
  first_name: string;
  last_name: string | null;
  language_code: string | null;
}

export interface PlayerProfile {
  user: UserRow;
  profile: ProfileRow;
}

export interface ChatInput {
  id: number;
  title: string;
  type: string;
}

export class UserService {
  constructor(private readonly db: Database) {}

  async ensureUser(input: TelegramUserInput, touchLastSeen = true): Promise<UserRow> {
    await this.db.transaction().execute(async (trx) => {
      await sql`
        INSERT INTO users (telegram_id, username, first_name, last_name, language_code)
        VALUES (${input.id}, ${input.username}, ${input.first_name}, ${input.last_name}, ${input.language_code})
        ON DUPLICATE KEY UPDATE
          username = ${input.username},
          first_name = ${input.first_name},
          last_name = ${input.last_name},
          language_code = ${input.language_code},
          last_seen_at = ${touchLastSeen ? sql`CURRENT_TIMESTAMP(3)` : sql`last_seen_at`}
      `.execute(trx);

      await sql`
        INSERT IGNORE INTO player_profiles (user_id) VALUES (${input.id})
      `.execute(trx);
    });

    const user = await this.db
      .selectFrom('users')
      .selectAll()
      .where('telegram_id', '=', input.id)
      .executeTakeFirstOrThrow();
    return user;
  }

  async touchUser(userId: number): Promise<void> {
    await this.db
      .updateTable('users')
      .set({ last_seen_at: new Date() })
      .where('telegram_id', '=', userId)
      .execute();
  }

  async getUser(userId: number): Promise<UserRow | undefined> {
    return this.db
      .selectFrom('users')
      .selectAll()
      .where('telegram_id', '=', userId)
      .executeTakeFirst();
  }

  async getProfile(userId: number): Promise<PlayerProfile | null> {
    const row = await this.db
      .selectFrom('users as u')
      .innerJoin('player_profiles as p', 'p.user_id', 'u.telegram_id')
      .selectAll('u')
      .select([
        'p.xp',
        'p.level',
        'p.matches_played',
        'p.wins',
        'p.losses',
        'p.draws',
        'p.current_streak',
        'p.best_streak',
        'p.rating',
        'p.created_at as profile_created_at',
        'p.updated_at as profile_updated_at',
        'p.user_id as profile_user_id',
      ])
      .where('u.telegram_id', '=', userId)
      .executeTakeFirst();

    if (!row) return null;
    return {
      user: {
        telegram_id: row.telegram_id,
        username: row.username,
        first_name: row.first_name,
        last_name: row.last_name,
        language_code: row.language_code,
        created_at: row.created_at,
        updated_at: row.updated_at,
        last_seen_at: row.last_seen_at,
      },
      profile: {
        user_id: row.profile_user_id,
        xp: row.xp,
        level: row.level,
        matches_played: row.matches_played,
        wins: row.wins,
        losses: row.losses,
        draws: row.draws,
        current_streak: row.current_streak,
        best_streak: row.best_streak,
        rating: row.rating,
        created_at: row.profile_created_at,
        updated_at: row.profile_updated_at,
      },
    };
  }

  async upsertChat(input: ChatInput): Promise<void> {
    await this.db
      .insertInto('telegram_chats')
      .values({ chat_id: input.id, title: input.title, type: input.type })
      .onDuplicateKeyUpdate({
        title: input.title,
        type: input.type,
        updated_at: new Date(),
      })
      .execute();
  }
}
