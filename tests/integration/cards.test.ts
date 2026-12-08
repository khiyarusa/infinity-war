import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createTestContext,
  createUser,
  hasTestDatabase,
  type TestContext,
} from '../helpers/test-context.js';
import { ConfigurationError, ValidationError } from '../../src/shared/errors.js';
import type { UploadStepResult } from '../../src/services/upload-service.js';

const describeDb = hasTestDatabase() ? describe : describe.skip;
const OWNER = 900000001;
const GROUP = -1000000000001;
const ARCHIVE = -1000000000002;

describeDb('card upload, duplicate detection, and card IDs (MySQL integration)', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await createTestContext(process.env.TEST_DATABASE_URL as string);
  });

  beforeEach(async () => {
    await ctx.resetData();
    await createUser(ctx.deps.users, OWNER, 'Owner');
  });

  afterAll(async () => {
    await ctx.close();
  });

  async function startUpload(sourceMessageId: number, fileId: string, fileUniqueId: string) {
    const session = await ctx.deps.uploads.startSession({
      adminId: OWNER,
      uploadChatId: GROUP,
      sourceMessageId,
      fileId,
      fileUniqueId,
      wizardChatId: GROUP,
    });
    await ctx.deps.uploads.attachWizardMessage(session.id, GROUP, 777);
    return session;
  }

  async function runWizard(
    sessionId: string,
    values: { name: string; power: string; stamina: string; agility: string },
  ): Promise<UploadStepResult> {
    await ctx.deps.uploads.submitStep(sessionId, OWNER, values.name);
    await ctx.deps.uploads.submitStep(sessionId, OWNER, values.power);
    await ctx.deps.uploads.submitStep(sessionId, OWNER, values.stamina);
    return ctx.deps.uploads.submitStep(sessionId, OWNER, values.agility);
  }

  async function directCard(input: { name: string; fileUniqueId: string; fileId?: string }) {
    return ctx.db.transaction().execute((trx) =>
      ctx.deps.cards.createCard(trx, {
        name: input.name,
        power: 80,
        stamina: 70,
        agility: 60,
        imageFileId: input.fileId ?? input.fileUniqueId,
        imageFileUniqueId: input.fileUniqueId,
        archivedChatId: ARCHIVE,
        archivedMessageId: 1000,
        uploadedBy: OWNER,
      }),
    );
  }

  it('uploads a card, archives its image, and assigns card ID 1', async () => {
    const session = await startUpload(501, 'source-file-1', 'unique:source-file-1');
    const result = await runWizard(session.id, {
      name: 'Naruto Uzumaki',
      power: '90',
      stamina: '85',
      agility: '80',
    });
    expect(result.completedWizard).toBe(true);
    expect(result.duplicates).toEqual([]);
    expect(result.session.step).toBe('confirm');
    expect(await ctx.deps.cards.getNextCardId()).toBe(1);

    const { card, session: finished } = await ctx.deps.uploads.confirm(session.id, OWNER, false);
    expect(card.id).toBe(1);
    expect(card.name).toBe('Naruto Uzumaki');
    expect(card.normalized_name).toBe('naruto uzumaki');
    expect(card.power).toBe(90);
    expect(card.stamina).toBe(85);
    expect(card.agility).toBe(80);
    expect(card.archived_chat_id).toBe(ARCHIVE);
    expect(card.image_file_unique_id).toBe('unique:source-file-1');
    expect(finished.status).toBe('completed');
    expect(finished.card_id).toBe(1);
    expect(await ctx.deps.cards.getNextCardId()).toBe(2);

    const archived = ctx.api.photos.at(-1);
    expect(archived?.chatId).toBe(ARCHIVE);
    expect(archived?.text).toContain('Naruto Uzumaki');
    expect(archived?.text).toContain('INFINITY WAR');
    expect(archived?.fileUniqueId).toBe('unique:source-file-1');

    const archiveEdit = ctx.api.edits.at(-1);
    expect(archiveEdit?.caption).toBe(true);
    expect(archiveEdit?.text).toContain('#0001');
    expect(archiveEdit?.text).toContain('Uploaded by');
    expect(archiveEdit?.text).toMatch(/https:\/\/t\.me\/user_900000001|tg:\/\/user\?id=900000001/);
    expect(archiveEdit?.text).not.toContain('administrator 900000001');

    const action = await ctx.db
      .selectFrom('admin_actions')
      .selectAll()
      .where('action', '=', 'card.upload.confirm')
      .executeTakeFirst();
    expect(action?.target_id).toBe('1');

    const search = await ctx.deps.cards.search('naruto');
    expect(search.map((entry) => entry.id)).toEqual([1]);
    const list = await ctx.deps.cards.list(0, 5);
    expect(list.total).toBe(1);
    expect(list.cards[0]?.name).toBe('Naruto Uzumaki');
    const stats = await ctx.deps.stats.getStats();
    expect(stats.cards).toBe(1);
    expect(stats.activeMatches).toBe(0);
  });

  it('detects normalized duplicate names and requires explicit confirmation', async () => {
    await directCard({ name: 'Naruto Uzumaki', fileUniqueId: 'unique:existing-a' });
    const session = await startUpload(502, 'source-file-2', 'unique:source-file-2');
    const result = await runWizard(session.id, {
      name: '  naruto    UZUMAKI ',
      power: '75',
      stamina: '75',
      agility: '75',
    });
    expect(result.duplicates).toHaveLength(1);
    expect(result.duplicates[0]?.reasons).toContain('name');
    expect(result.duplicates[0]?.card.id).toBe(1);

    await expect(ctx.deps.uploads.confirm(session.id, OWNER, false)).rejects.toMatchObject({
      code: 'DUPLICATE_CONFIRM_REQUIRED',
    });

    const confirmed = await ctx.deps.uploads.confirm(session.id, OWNER, true);
    expect(confirmed.card.id).toBe(2);
    expect(confirmed.card.normalized_name).toBe('naruto uzumaki');

    const count = await ctx.db
      .selectFrom('cards')
      .select((eb) => eb.fn.countAll<number>().as('count'))
      .executeTakeFirstOrThrow();
    expect(Number(count.count)).toBe(2);
  });

  it('detects duplicates by Telegram file_unique_id even with a different name', async () => {
    await directCard({ name: 'First Name', fileUniqueId: 'unique:same-image' });
    const session = await startUpload(503, 'source-file-3', 'unique:same-image');
    const result = await runWizard(session.id, {
      name: 'Different Name',
      power: '50',
      stamina: '50',
      agility: '50',
    });
    expect(result.duplicates[0]?.reasons).toContain('file');
  });

  it('rejects invalid stats and keeps the wizard on the same step', async () => {
    const session = await startUpload(504, 'source-file-4', 'unique:source-file-4');
    await ctx.deps.uploads.submitStep(session.id, OWNER, 'Sasuke Uchiha');
    await expect(ctx.deps.uploads.submitStep(session.id, OWNER, '0')).rejects.toBeInstanceOf(
      ValidationError,
    );
    const afterError = await ctx.deps.uploads.requireSession(session.id);
    expect(afterError.step).toBe('power');
    expect(afterError.power).toBeNull();

    const next = await ctx.deps.uploads.submitStep(session.id, OWNER, '50');
    expect(next.session.step).toBe('stamina');
  });

  it('cancels an upload without creating a card', async () => {
    const session = await startUpload(505, 'source-file-5', 'unique:source-file-5');
    await ctx.deps.uploads.submitStep(session.id, OWNER, 'Cancelled Card');
    const cancelled = await ctx.deps.uploads.cancel(session.id, OWNER);
    expect(cancelled.status).toBe('cancelled');
    expect(await ctx.deps.cards.getNextCardId()).toBe(1);
    await expect(ctx.deps.uploads.confirm(session.id, OWNER, false)).rejects.toMatchObject({
      code: 'CONFLICT',
    });
  });

  it('rolls back to a retryable state when Telegram archiving fails', async () => {
    const session = await startUpload(506, 'source-file-6', 'unique:source-file-6');
    await runWizard(session.id, {
      name: 'Retry Card',
      power: '60',
      stamina: '60',
      agility: '60',
    });
    ctx.api.failNextPhoto = true;
    await expect(ctx.deps.uploads.confirm(session.id, OWNER, false)).rejects.toBeInstanceOf(
      ConfigurationError,
    );

    const afterFailure = await ctx.deps.uploads.requireSession(session.id);
    expect(afterFailure.status).toBe('collecting');
    expect(afterFailure.card_id).toBeNull();
    expect(await ctx.deps.cards.getNextCardId()).toBe(1);

    const retried = await ctx.deps.uploads.confirm(session.id, OWNER, false);
    expect(retried.card.id).toBe(1);
  });

  it('treats a repeated confirmation as idempotent', async () => {
    const session = await startUpload(507, 'source-file-7', 'unique:source-file-7');
    await runWizard(session.id, {
      name: 'Idempotent Card',
      power: '70',
      stamina: '70',
      agility: '70',
    });
    const first = await ctx.deps.uploads.confirm(session.id, OWNER, false);
    const second = await ctx.deps.uploads.confirm(session.id, OWNER, false);
    expect(second.card.id).toBe(first.card.id);
    const count = await ctx.db
      .selectFrom('cards')
      .select((eb) => eb.fn.countAll<number>().as('count'))
      .executeTakeFirstOrThrow();
    expect(Number(count.count)).toBe(1);
  });

  it('does not allow a second simultaneous upload wizard per administrator', async () => {
    await startUpload(508, 'source-file-8', 'unique:source-file-8');
    await expect(startUpload(509, 'source-file-9', 'unique:source-file-9')).rejects.toMatchObject({
      code: 'ACTIVE_UPLOAD',
    });
  });

  it('never reuses card IDs after deletion', async () => {
    const first = await directCard({ name: 'Deleted Card', fileUniqueId: 'unique:delete' });
    expect(first.id).toBe(1);
    await ctx.db.deleteFrom('cards').where('id', '=', first.id).execute();
    const second = await directCard({ name: 'Next Card', fileUniqueId: 'unique:next' });
    expect(second.id).toBe(2);
  });

  it('allocates unique sequential IDs under concurrent transactions', async () => {
    const created = await Promise.all(
      Array.from({ length: 6 }, (_, index) =>
        ctx.db.transaction().execute((trx) =>
          ctx.deps.cards.createCard(trx, {
            name: `Concurrent ${index}`,
            power: 10 + index,
            stamina: 20 + index,
            agility: 30 + index,
            imageFileId: `file-${index}`,
            imageFileUniqueId: `unique-concurrent-${index}`,
            archivedChatId: ARCHIVE,
            archivedMessageId: 2000 + index,
            uploadedBy: OWNER,
          }),
        ),
      ),
    );
    const ids = created.map((card) => card.id).sort((left, right) => left - right);
    expect(ids).toEqual([1, 2, 3, 4, 5, 6]);
    expect(new Set(ids).size).toBe(ids.length);
    expect(await ctx.deps.cards.getNextCardId()).toBe(7);
  });

  it('only accepts uploads in the configured group', async () => {
    await expect(
      ctx.deps.uploads.startSession({
        adminId: OWNER,
        uploadChatId: -999,
        sourceMessageId: 510,
        fileId: 'source-file-10',
        fileUniqueId: 'unique:source-file-10',
        wizardChatId: -999,
      }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });
});
