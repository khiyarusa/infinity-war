import type { Database } from '../database/client.js';
import { addDays } from '../shared/time.js';

export class UpdateService {
  constructor(private readonly db: Database) {}

  /**
   * Atomically claims a Telegram update. Returns false when the update was
   * already processed (Telegram retries after restarts or network failures).
   */
  async claimUpdate(updateId: number): Promise<boolean> {
    const result = await this.db
      .insertInto('telegram_updates')
      .values({ update_id: updateId })
      .ignore()
      .executeTakeFirst();
    return Number(result.numInsertedOrUpdatedRows ?? 0) === 1;
  }

  async cleanup(retentionDays: number): Promise<number> {
    const cutoff = addDays(new Date(), -retentionDays);
    const result = await this.db
      .deleteFrom('telegram_updates')
      .where('received_at', '<', cutoff)
      .executeTakeFirst();
    return Number(result.numDeletedRows ?? 0);
  }
}
