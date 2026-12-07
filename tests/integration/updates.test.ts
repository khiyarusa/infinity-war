import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createTestContext,
  createUser,
  hasTestDatabase,
  type TestContext,
} from '../helpers/test-context.js';
import { ADMIN_FLOWS } from '../../src/services/admin-flow-service.js';
import { addDays } from '../../src/shared/time.js';

const describeDb = hasTestDatabase() ? describe : describe.skip;

describeDb('Telegram update deduplication and admin flows', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await createTestContext(process.env.TEST_DATABASE_URL as string);
  });

  beforeEach(async () => {
    await ctx.resetData();
  });

  afterAll(async () => {
    await ctx.close();
  });

  it('atomically claims a Telegram update exactly once', async () => {
    const first = await ctx.deps.updates.claimUpdate(700000001);
    const second = await ctx.deps.updates.claimUpdate(700000001);
    expect(first).toBe(true);
    expect(second).toBe(false);

    const concurrent = await Promise.all(
      Array.from({ length: 8 }, () => ctx.deps.updates.claimUpdate(700000002)),
    );
    expect(concurrent.filter(Boolean)).toHaveLength(1);
  });

  it('cleans stale deduplication rows without touching recent ones', async () => {
    await ctx.db
      .insertInto('telegram_updates')
      .values({
        update_id: 700000010,
        received_at: addDays(new Date(), -20),
      })
      .execute();
    await ctx.deps.updates.claimUpdate(700000011);

    const removed = await ctx.deps.updates.cleanup(14);
    expect(removed).toBe(1);

    const remaining = await ctx.db.selectFrom('telegram_updates').select('update_id').execute();
    expect(remaining.map((row) => row.update_id)).toEqual([700000011]);
  });

  it('persists admin text flows and expires stale ones', async () => {
    await createUser(ctx.deps.users, 666666666, 'Admin');
    await ctx.deps.adminFlows.set(666666666, 666666666, 42, ADMIN_FLOWS.cardSearch);
    const active = await ctx.deps.adminFlows.get(666666666);
    expect(active?.flow).toBe(ADMIN_FLOWS.cardSearch);
    expect(active?.message_id).toBe(42);

    await ctx.db
      .updateTable('admin_flows')
      .set({ updated_at: addDays(new Date(), -1) })
      .where('admin_id', '=', 666666666)
      .execute();
    expect(await ctx.deps.adminFlows.get(666666666)).toBeNull();

    await ctx.deps.adminFlows.set(666666666, 666666666, null, ADMIN_FLOWS.addAdmin);
    await ctx.deps.adminFlows.clear(666666666);
    expect(await ctx.deps.adminFlows.get(666666666)).toBeNull();
  });
});
