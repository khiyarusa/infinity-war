import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { createDatabase, connectionFromUrl, type Database } from '../../src/database/client.js';
import {
  getMigrationStatus,
  migrateToLatest,
  rollbackLatest,
} from '../../src/database/migrator.js';
import { hasTestDatabase } from '../helpers/test-context.js';
import { waitForDatabase } from '../helpers/db-wait.js';

const describeDb = hasTestDatabase() ? describe : describe.skip;

describeDb('database migrations', () => {
  const databaseUrl = process.env.TEST_DATABASE_URL as string;
  const databaseName = `infinity_war_migration_${Date.now()}`;
  let adminDb: Database;
  let tempDb: Database;

  beforeAll(async () => {
    await waitForDatabase(databaseUrl);
    const connection = connectionFromUrl(databaseUrl, 2);
    adminDb = createDatabase({ ...connection, database: 'mysql', poolSize: 2 });
    await sql
      .raw(`CREATE DATABASE \`${databaseName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`)
      .execute(adminDb);
    tempDb = createDatabase({ ...connection, database: databaseName, poolSize: 2 });
  });

  afterAll(async () => {
    await tempDb?.destroy();
    if (adminDb) {
      await sql.raw(`DROP DATABASE IF EXISTS \`${databaseName}\``).execute(adminDb);
      await adminDb.destroy();
    }
  });

  async function tableExists(name: string): Promise<boolean> {
    const result = await sql<{ total: number }>`
      SELECT COUNT(*) AS total FROM information_schema.tables
      WHERE table_schema = ${databaseName} AND table_name = ${name}
    `.execute(tempDb);
    return Number(result.rows[0]?.total ?? 0) > 0;
  }

  it('migrates up, reports status, rolls back, and migrates up again', async () => {
    const applied = await migrateToLatest(tempDb);
    expect(applied.some((result) => result.name === '001_initial')).toBe(true);
    expect(applied.some((result) => result.name === '002_phase2_draft')).toBe(true);
    expect(applied.some((result) => result.name === '003_phase3_battle')).toBe(true);
    expect(applied.some((result) => result.name === '004_stamina')).toBe(true);
    expect(applied.some((result) => result.name === '005_uploader_role')).toBe(true);
    expect(await tableExists('users')).toBe(true);
    expect(await tableExists('cards')).toBe(true);
    expect(await tableExists('matches')).toBe(true);
    expect(await tableExists('match_deck')).toBe(true);
    expect(await tableExists('match_claims')).toBe(true);
    expect(await tableExists('match_card_transactions')).toBe(true);
    expect(await tableExists('battle_results')).toBe(true);
    expect(await tableExists('battle_rounds')).toBe(true);
    expect(await tableExists('player_rating_history')).toBe(true);

    const status = await getMigrationStatus(tempDb);
    expect(status.find((entry) => entry.name === '001_initial')?.status).toBe('executed');
    expect(status.find((entry) => entry.name === '002_phase2_draft')?.status).toBe('executed');
    expect(status.find((entry) => entry.name === '003_phase3_battle')?.status).toBe('executed');
    expect(status.find((entry) => entry.name === '004_stamina')?.status).toBe('executed');
    expect(status.find((entry) => entry.name === '005_uploader_role')?.status).toBe('executed');

    const uploaderRole = await sql<{ total: number }>`
      SELECT COUNT(*) AS total FROM roles WHERE code = 'uploader'
    `.execute(tempDb);
    expect(Number(uploaderRole.rows[0]?.total ?? 0)).toBe(1);
    const uploaderPermission = await sql<{ total: number }>`
      SELECT COUNT(*) AS total FROM permissions WHERE code = 'uploaders.manage'
    `.execute(tempDb);
    expect(Number(uploaderPermission.rows[0]?.total ?? 0)).toBe(1);

    const rolledBackUploader = await rollbackLatest(tempDb);
    expect(rolledBackUploader.some((result) => result.name === '005_uploader_role')).toBe(true);
    const uploaderRoleAfter = await sql<{ total: number }>`
      SELECT COUNT(*) AS total FROM roles WHERE code = 'uploader'
    `.execute(tempDb);
    expect(Number(uploaderRoleAfter.rows[0]?.total ?? 0)).toBe(0);

    const staminaColumn = await sql<{ total: number }>`
      SELECT COUNT(*) AS total FROM information_schema.columns
      WHERE table_schema = ${databaseName} AND table_name = 'cards' AND column_name = 'stamina'
    `.execute(tempDb);
    expect(Number(staminaColumn.rows[0]?.total ?? 0)).toBe(1);

    const rolledBackStamina = await rollbackLatest(tempDb);
    expect(rolledBackStamina.some((result) => result.name === '004_stamina')).toBe(true);
    const speedColumn = await sql<{ total: number }>`
      SELECT COUNT(*) AS total FROM information_schema.columns
      WHERE table_schema = ${databaseName} AND table_name = 'cards' AND column_name = 'speed'
    `.execute(tempDb);
    expect(Number(speedColumn.rows[0]?.total ?? 0)).toBe(1);

    const rolledBackPhase3 = await rollbackLatest(tempDb);
    expect(rolledBackPhase3.some((result) => result.name === '003_phase3_battle')).toBe(true);
    expect(await tableExists('battle_results')).toBe(false);
    expect(await tableExists('match_deck')).toBe(true);

    const rolledBackPhase2 = await rollbackLatest(tempDb);
    expect(rolledBackPhase2.some((result) => result.name === '002_phase2_draft')).toBe(true);
    expect(await tableExists('match_deck')).toBe(false);
    expect(await tableExists('users')).toBe(true);

    const rolledBackPhase1 = await rollbackLatest(tempDb);
    expect(rolledBackPhase1.some((result) => result.name === '001_initial')).toBe(true);
    expect(await tableExists('users')).toBe(false);
    expect(await tableExists('cards')).toBe(false);

    const statusAfterRollback = await getMigrationStatus(tempDb);
    expect(statusAfterRollback.find((entry) => entry.name === '001_initial')?.status).toBe(
      'pending',
    );

    await migrateToLatest(tempDb);
    expect(await tableExists('users')).toBe(true);
    expect(await tableExists('match_deck')).toBe(true);
    expect(await tableExists('battle_results')).toBe(true);

    const seeded = await sql<{ total: number }>`
      SELECT COUNT(*) AS total FROM permissions
    `.execute(tempDb);
    expect(Number(seeded.rows[0]?.total ?? 0)).toBe(11);
  });
});
