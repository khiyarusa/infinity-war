import type { Database } from '../database/client.js';
import type { AdminFlowsTable } from '../database/types.js';
import type { Selectable } from 'kysely';

export type AdminFlowRow = Selectable<AdminFlowsTable>;

export const ADMIN_FLOWS = {
  cardSearch: 'card_search',
  addAdmin: 'add_admin',
  cardEdit: 'card_edit',
  uploaderAdd: 'uploader_add',
  settingsSet: 'settings_set',
  databaseReset: 'database_reset',
} as const;

const FLOW_TTL_MS = 15 * 60_000;

export class AdminFlowService {
  constructor(private readonly db: Database) {}

  async set(
    adminId: number,
    chatId: number,
    messageId: number | null,
    flow: string,
    payload: string | null = null,
  ): Promise<void> {
    await this.db
      .insertInto('admin_flows')
      .values({
        admin_id: adminId,
        chat_id: chatId,
        message_id: messageId,
        flow,
        payload,
      })
      .onDuplicateKeyUpdate({
        chat_id: chatId,
        message_id: messageId,
        flow,
        payload,
        updated_at: new Date(),
      })
      .execute();
  }

  async get(adminId: number): Promise<AdminFlowRow | null> {
    const row = await this.db
      .selectFrom('admin_flows')
      .selectAll()
      .where('admin_id', '=', adminId)
      .executeTakeFirst();
    if (!row) return null;
    if (Date.now() - row.updated_at.getTime() > FLOW_TTL_MS) {
      await this.clear(adminId);
      return null;
    }
    return row;
  }

  async clear(adminId: number): Promise<void> {
    await this.db.deleteFrom('admin_flows').where('admin_id', '=', adminId).execute();
  }
}
