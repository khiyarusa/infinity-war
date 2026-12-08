import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createTestContext,
  createUser,
  hasTestDatabase,
  type TestContext,
} from '../helpers/test-context.js';
import { addSeconds } from '../../src/shared/time.js';
import { handleUploadCardCommand } from '../../src/bot/handlers/upload.js';
import type { Context } from 'grammy';

const describeDb = hasTestDatabase() ? describe : describe.skip;
const GROUP = -1000000000060;
const UPLOAD_CHAT = -1000000000001;

describeDb('uploader role, card ownership, and upload controls (MySQL integration)', () => {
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

  async function makeCard(uploadedBy: number, name: string) {
    return ctx.db.transaction().execute((trx) =>
      ctx.deps.cards.createCard(trx, {
        name,
        power: 50,
        stamina: 50,
        agility: 50,
        imageFileId: `uploader-file-${name}`,
        imageFileUniqueId: `uploader-unique-${name}`,
        archivedChatId: -1000000000002,
        archivedMessageId: 70_000,
        uploadedBy,
      }),
    );
  }

  it('adds an uploader by numeric ID and by username, with server-side permissions', async () => {
    const uploader = await createUser(ctx.deps.users, 801, 'Uploader One');
    await createUser(ctx.deps.users, 802, 'Player Two');
    expect(await ctx.deps.permissions.hasPermission(801, 'cards.upload')).toBe(false);

    const resolvedById = await ctx.deps.uploaders.resolveIdentifier('801');
    expect(resolvedById.telegram_id).toBe(801);
    const resolvedByUsername = await ctx.deps.uploaders.resolveIdentifier('@user_801');
    expect(resolvedByUsername.telegram_id).toBe(801);
    const resolvedBoth = await ctx.deps.uploaders.resolveIdentifier('801 @user_801');
    expect(resolvedBoth.telegram_id).toBe(801);
    await expect(ctx.deps.uploaders.resolveIdentifier('801 @other_user')).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });

    await expect(ctx.deps.uploaders.addUploader(802, 801)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    const detail = await ctx.deps.uploaders.addUploader(900000001, 801);
    expect(detail.hasUploaderRole).toBe(true);
    expect(await ctx.deps.permissions.hasPermission(801, 'cards.upload')).toBe(true);
    expect(await ctx.deps.permissions.hasPermission(801, 'admin.panel')).toBe(false);
    expect(await ctx.deps.permissions.getRoleTitleFa(801)).toBe('آپلودر');
    expect(await ctx.deps.permissions.hasPermission(900000002, 'uploaders.manage')).toBe(true);

    const entries = await ctx.deps.uploaders.listUploaders();
    expect(entries.some((entry) => entry.user.telegram_id === uploader.telegram_id)).toBe(true);
  });

  it('manages uploader cards: counts, pagination, purge unused, retain historical', async () => {
    const uploader = await createUser(ctx.deps.users, 811, 'Uploader Cards');
    const opponent = await createUser(ctx.deps.users, 812, 'Opponent');
    await ctx.deps.uploaders.addUploader(900000001, 811);
    const unusedA = await makeCard(811, 'Unused A');
    const used = await makeCard(811, 'Used B');
    const unusedC = await makeCard(811, 'Unused C');

    await ctx.db
      .insertInto('telegram_chats')
      .values({ chat_id: GROUP, title: 'Uploader Arena', type: 'supergroup' })
      .execute();
    const match = await ctx.db
      .insertInto('matches')
      .values({
        chat_id: GROUP,
        mode: 'challenge',
        state: 'CANCELLED',
        challenger_id: uploader.telegram_id,
        opponent_id: opponent.telegram_id,
        message_id: null,
        message_thread_id: null,
        created_by: uploader.telegram_id,
        version: 0,
        accepted_at: null,
        expires_at: addSeconds(new Date(), 3600),
        completed_at: null,
      })
      .executeTakeFirst();
    await ctx.db
      .insertInto('match_deck')
      .values({
        match_id: Number(match.insertId),
        card_id: used.id,
        position: 0,
        name: used.name,
        power: used.power,
        stamina: used.stamina,
        agility: used.agility,
        image_file_id: used.image_file_id,
        image_file_unique_id: used.image_file_unique_id,
        status: 'AWARDED',
        awarded_to: uploader.telegram_id,
        award_type: 'claim',
        price: 0,
        awarded_at: new Date(),
      })
      .execute();

    const detail = await ctx.deps.uploaders.getDetail(811);
    expect(detail.totalCards).toBe(3);
    expect(detail.activeCards).toBe(3);
    expect(detail.usedCards).toBe(1);
    const page = await ctx.deps.uploaders.listCards(811, 0, 2);
    expect(page.total).toBe(3);
    expect(page.cards).toHaveLength(2);

    const result = await ctx.deps.uploaders.deleteUploadedCards(900000001, 811);
    expect(result).toMatchObject({ totalCards: 3, deletedCards: 2, deactivatedCards: 1 });
    expect(await ctx.deps.cards.getById(unusedA.id)).toBeNull();
    expect(await ctx.deps.cards.getById(unusedC.id)).toBeNull();
    const retained = await ctx.deps.cards.requireById(used.id);
    expect(retained.is_active).toBe(0);

    const after = await ctx.deps.uploaders.getDetail(811);
    expect(after.totalCards).toBe(1);
    expect(after.activeCards).toBe(0);
    expect(after.inactiveCards).toBe(1);
    expect(after.usedCards).toBe(1);

    const actions = await ctx.deps.permissions.getRecentActions(10);
    expect(actions.some((action) => action.action === 'uploader.cards.purge')).toBe(true);
  });

  it('removes the uploader role without touching cards or other roles', async () => {
    await createUser(ctx.deps.users, 821, 'Removable');
    await ctx.deps.uploaders.addUploader(900000001, 821);
    await makeCard(821, 'Kept Card');
    const before = await ctx.deps.uploaders.getDetail(821);
    expect(before.hasUploaderRole).toBe(true);
    expect(before.totalCards).toBe(1);

    await ctx.deps.uploaders.removeUploader(900000001, 821);
    const after = await ctx.deps.uploaders.getDetail(821);
    expect(after.hasUploaderRole).toBe(false);
    expect(after.totalCards).toBe(1);
    expect(await ctx.deps.permissions.hasPermission(821, 'cards.upload')).toBe(false);
    expect(
      (await ctx.deps.uploaders.listUploaders()).some((entry) => entry.user.telegram_id === 821),
    ).toBe(true);
  });

  it('silently ignores /ucard from ordinary players and accepts authorized uploaders', async () => {
    const player = await createUser(ctx.deps.users, 831, 'Player');
    await createUser(ctx.deps.users, 832, 'Uploader');
    await ctx.deps.uploaders.addUploader(900000001, 832);

    const playerReplies: string[] = [];
    const playerCtx = {
      from: { id: player.telegram_id, is_bot: false, first_name: 'Player' },
      chat: { id: UPLOAD_CHAT, type: 'supergroup', title: 'Upload' },
      message: { reply_to_message: null },
      reply: vi.fn(async (text: string) => {
        playerReplies.push(text);
      }),
    } as unknown as Context;
    await handleUploadCardCommand(playerCtx, ctx.deps);
    expect(playerReplies).toHaveLength(0);

    const uploaderReplies: string[] = [];
    const uploaderCtx = {
      from: { id: 832, is_bot: false, first_name: 'Uploader' },
      chat: { id: UPLOAD_CHAT, type: 'supergroup', title: 'Upload' },
      message: { reply_to_message: null },
      reply: vi.fn(async (text: string) => {
        uploaderReplies.push(text);
      }),
    } as unknown as Context;
    await handleUploadCardCommand(uploaderCtx, ctx.deps);
    expect(uploaderReplies).toHaveLength(1);
    expect(uploaderReplies[0]).toContain('/ucard');
  });
});
