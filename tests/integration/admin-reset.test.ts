import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createTestContext,
  createUser,
  hasTestDatabase,
  type TestContext,
} from '../helpers/test-context.js';
import { addSeconds } from '../../src/shared/time.js';

const describeDb = hasTestDatabase() ? describe : describe.skip;
const CHAT = -1000000000099;
const ARCHIVE = -1000000000098;

describeDb('database reset and dynamic settings (MySQL integration)', () => {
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

  async function seedMatch(state: 'CANCELLED' | 'ACTIVE', userId: number): Promise<void> {
    await ctx.db
      .insertInto('telegram_chats')
      .values({ chat_id: CHAT, title: 'Reset Arena', type: 'supergroup' })
      .ignore()
      .execute();
    await ctx.db
      .insertInto('matches')
      .values({
        chat_id: CHAT,
        mode: 'challenge',
        state,
        challenger_id: userId,
        opponent_id: null,
        message_id: null,
        message_thread_id: null,
        created_by: userId,
        version: 0,
        accepted_at: null,
        expires_at: addSeconds(new Date(), 3600),
        completed_at: null,
      })
      .execute();
  }

  it('wipes players, cards, matches, uploads, and archives while preserving admins and config', async () => {
    const player = await createUser(ctx.deps.users, 701, 'Reset Player');
    await ctx.deps.uploaders.addUploader(900000001, 701);
    const card = await ctx.db.transaction().execute((trx) =>
      ctx.deps.cards.createCard(trx, {
        name: 'Reset Card',
        power: 50,
        stamina: 60,
        agility: 70,
        imageFileId: 'reset-file',
        imageFileUniqueId: 'reset-unique',
        archivedChatId: ARCHIVE,
        archivedMessageId: 77_000,
        uploadedBy: 701,
      }),
    );
    await seedMatch('CANCELLED', player.telegram_id);
    await ctx.deps.configService.set('upload.group_id', String(ARCHIVE), 900000001);

    const before = await ctx.deps.reset.getSummary();
    expect(before.users).toBe(3);
    expect(before.cards).toBe(1);
    expect(before.matches).toBe(1);
    expect(before.activeMatches).toBe(0);

    const result = await ctx.deps.reset.reset(900000001);
    expect(result).toMatchObject({
      usersDeleted: 1,
      cardsDeleted: 1,
      matchesDeleted: 1,
      adminsPreserved: 2,
    });

    const after = await ctx.deps.reset.getSummary();
    expect(after).toMatchObject({
      users: 2,
      cards: 0,
      matches: 0,
      uploadSessions: 0,
      activeMatches: 0,
      admins: 2,
    });

    expect(await ctx.deps.cards.getById(card.id)).toBeNull();
    expect(await ctx.deps.permissions.getRoleCodes(701)).toEqual([]);
    expect(await ctx.deps.permissions.isOwner(900000001)).toBe(true);
    expect(await ctx.deps.permissions.getRoleCodes(900000002)).toContain('admin');
    expect(await ctx.deps.configService.getUploadSettings()).toMatchObject({
      groupId: ARCHIVE,
    });

    const counter = await ctx.db
      .selectFrom('counters')
      .selectAll()
      .where('name', '=', 'card_id')
      .executeTakeFirstOrThrow();
    expect(Number(counter.next_value)).toBe(1);

    const actions = await ctx.deps.permissions.getRecentActions(10);
    expect(actions.some((action) => action.action === 'database.reset')).toBe(true);
    expect(ctx.api.deleted).toContainEqual({ chatId: ARCHIVE, messageId: 77_000 });
  });

  it('refuses reset from non-owners and while a match is active', async () => {
    const player = await createUser(ctx.deps.users, 702, 'Active Player');
    await seedMatch('ACTIVE', player.telegram_id);

    await expect(ctx.deps.reset.reset(900000002)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    await expect(ctx.deps.reset.reset(900000001)).rejects.toMatchObject({
      code: 'ACTIVE_MATCHES',
    });

    expect(await ctx.deps.users.getUser(702)).toBeTruthy();
  });

  it('updates dynamic settings with validation and persists them in bot_config', async () => {
    await ctx.deps.configService.updateSetting('upload_group', '-1001234567890', 900000001);
    expect((await ctx.deps.configService.getUploadSettings()).groupId).toBe(-1001234567890);

    await ctx.deps.configService.updateSetting('support_username', '@helpdesk', 900000001);
    expect(await ctx.deps.configService.getSupportUsername()).toBe('helpdesk');

    await expect(
      ctx.deps.configService.updateSetting('archive_channel', 'not-an-id', 900000001),
    ).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(
      ctx.deps.configService.updateSetting('membership_invite', 'ftp://bad', 900000001),
    ).rejects.toMatchObject({ code: 'VALIDATION' });

    const actions = await ctx.deps.permissions.getRecentActions(10);
    expect(actions.some((action) => action.action === 'settings.update')).toBe(true);
  });
});
