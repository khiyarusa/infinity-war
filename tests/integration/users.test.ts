import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createTestContext,
  createUser,
  hasTestDatabase,
  type TestContext,
} from '../helpers/test-context.js';
import { ForbiddenError, ValidationError } from '../../src/shared/errors.js';
import { ConfigService } from '../../src/services/config-service.js';
import { MembershipService } from '../../src/services/membership-service.js';
import { loadConfig } from '../../src/config/env.js';
import { createLogger } from '../../src/shared/logger.js';

const describeDb = hasTestDatabase() ? describe : describe.skip;

describeDb('users, roles, permissions, and membership (MySQL integration)', () => {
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

  it('registers a player once and never resets progression on repeated /start', async () => {
    const first = await createUser(ctx.deps.users, 111111111, 'Naruto');
    expect(first.telegram_id).toBe(111111111);
    const profile = await ctx.deps.users.getProfile(111111111);
    expect(profile?.profile.xp).toBe(0);
    expect(profile?.profile.level).toBe(1);

    await ctx.db
      .updateTable('player_profiles')
      .set({ xp: 420, level: 7, wins: 3, matches_played: 5 })
      .where('user_id', '=', 111111111)
      .execute();

    const second = await ctx.deps.users.ensureUser({
      id: 111111111,
      username: 'renamed_naruto',
      first_name: 'Naruto',
      last_name: 'Uzumaki',
      language_code: 'ja',
    });
    expect(second.username).toBe('renamed_naruto');
    expect(second.last_name).toBe('Uzumaki');

    const after = await ctx.deps.users.getProfile(111111111);
    expect(after?.profile.xp).toBe(420);
    expect(after?.profile.level).toBe(7);
    expect(after?.profile.wins).toBe(3);

    const count = await ctx.db
      .selectFrom('users')
      .select((eb) => eb.fn.countAll<number>().as('count'))
      .where('telegram_id', '=', 111111111)
      .executeTakeFirstOrThrow();
    expect(Number(count.count)).toBe(1);
  });

  it('seeds owner/admin roles and enforces backend permissions', async () => {
    expect(await ctx.deps.permissions.getRoleCodes(900000001)).toContain('owner');
    expect(await ctx.deps.permissions.getRoleCodes(900000002)).toContain('admin');

    await createUser(ctx.deps.users, 222222222, 'Regular');
    expect(await ctx.deps.permissions.isAdmin(222222222)).toBe(false);
    await expect(
      ctx.deps.permissions.requirePermission(222222222, 'admin.panel'),
    ).rejects.toBeInstanceOf(ForbiddenError);
    await expect(ctx.deps.permissions.requireOwner(900000002)).rejects.toBeInstanceOf(
      ForbiddenError,
    );

    await expect(
      ctx.deps.permissions.requirePermission(900000002, 'admin.panel'),
    ).resolves.toBeUndefined();
    await expect(
      ctx.deps.permissions.requirePermission(900000001, 'admins.manage'),
    ).resolves.toBeUndefined();
  });

  it('lets only the owner add and remove administrators', async () => {
    await createUser(ctx.deps.users, 333333333, 'Promoted');
    await expect(ctx.deps.permissions.addAdmin(900000002, 333333333)).rejects.toBeInstanceOf(
      ForbiddenError,
    );

    await ctx.deps.permissions.addAdmin(900000001, 333333333);
    expect(await ctx.deps.permissions.getRoleCodes(333333333)).toContain('admin');
    const admins = await ctx.deps.permissions.listAdmins();
    expect(admins.some((entry) => entry.userId === 333333333)).toBe(true);

    await expect(ctx.deps.permissions.removeAdmin(900000002, 333333333)).rejects.toBeInstanceOf(
      ForbiddenError,
    );

    await ctx.deps.permissions.removeAdmin(900000001, 333333333);
    expect(await ctx.deps.permissions.getRoleCodes(333333333)).not.toContain('admin');

    await expect(ctx.deps.permissions.removeAdmin(900000001, 900000001)).rejects.toBeInstanceOf(
      ValidationError,
    );
  });

  it('rejects adding an administrator who has not started the bot', async () => {
    await expect(ctx.deps.permissions.addAdmin(900000001, 444444444)).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
  });

  it('checks mandatory membership through Telegram and caches the result', async () => {
    await createUser(ctx.deps.users, 555555555, 'Member');
    const before = await ctx.deps.membership.check(555555555);
    expect(before.enabled).toBe(true);
    expect(before.member).toBe(false);

    ctx.api.setMember(-1000000000003, 555555555, 'member');
    const cached = await ctx.deps.membership.check(555555555);
    expect(cached.member).toBe(false);

    const fresh = await ctx.deps.membership.check(555555555, true);
    expect(fresh.member).toBe(true);

    ctx.api.setMember(-1000000000003, 555555555, 'restricted');
    const restricted = await ctx.deps.membership.check(555555555, true);
    expect(restricted.member).toBe(true);
  });

  it('disables membership checks when configuration is absent', async () => {
    const disabledConfig = loadConfig({
      NODE_ENV: 'test',
      BOT_TOKEN: '123456789:TEST',
      DB_HOST: '127.0.0.1',
      DB_NAME: 'unused',
    });
    const logger = createLogger('silent');
    const configService = new ConfigService(ctx.db, disabledConfig, logger);
    const service = new MembershipService(ctx.api, configService, disabledConfig, logger);
    const status = await service.check(123456789);
    expect(status.enabled).toBe(false);
    expect(status.member).toBe(true);
  });
});
