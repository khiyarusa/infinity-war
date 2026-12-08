import { sql } from 'kysely';
import { Migrator } from 'kysely/migration';
import type { Migration, MigrationProvider } from 'kysely/migration';
import type { Database } from './client.js';
import {
  downStatements as phase1Down,
  upStatements as phase1Up,
} from './migrations/001_initial.js';
import {
  downStatements as phase2Down,
  upStatements as phase2Up,
} from './migrations/002_phase2_draft.js';
import {
  downStatements as phase3Down,
  upStatements as phase3Up,
} from './migrations/003_phase3_battle.js';
import {
  downStatements as phase4Down,
  upStatements as phase4Up,
} from './migrations/004_stamina.js';
import {
  downStatements as phase5Down,
  upStatements as phase5Up,
} from './migrations/005_uploader_role.js';

async function runStatements(
  db: Parameters<Migration['up']>[0],
  statements: readonly string[],
): Promise<void> {
  for (const statement of statements) {
    await sql.raw(statement).execute(db);
  }
}

const initialMigration: Migration = {
  async up(db) {
    await runStatements(db, phase1Up);
  },
  async down(db) {
    await runStatements(db, phase1Down);
  },
};

const phase2Migration: Migration = {
  async up(db) {
    await runStatements(db, phase2Up);
  },
  async down(db) {
    await runStatements(db, phase2Down);
  },
};

const phase3Migration: Migration = {
  async up(db) {
    await runStatements(db, phase3Up);
  },
  async down(db) {
    await runStatements(db, phase3Down);
  },
};

const phase4Migration: Migration = {
  async up(db) {
    await runStatements(db, phase4Up);
  },
  async down(db) {
    await runStatements(db, phase4Down);
  },
};

const phase5Migration: Migration = {
  async up(db) {
    await runStatements(db, phase5Up);
  },
  async down(db) {
    await runStatements(db, phase5Down);
  },
};

class StaticMigrationProvider implements MigrationProvider {
  async getMigrations(): Promise<Record<string, Migration>> {
    return {
      '001_initial': initialMigration,
      '002_phase2_draft': phase2Migration,
      '003_phase3_battle': phase3Migration,
      '004_stamina': phase4Migration,
      '005_uploader_role': phase5Migration,
    };
  }
}

export function createMigrator(db: Database): Migrator {
  return new Migrator({
    db,
    provider: new StaticMigrationProvider(),
  });
}

export interface MigrationSummary {
  name: string;
  status: 'executed' | 'pending' | 'error';
  executedAt?: Date;
}

export async function migrateToLatest(db: Database): Promise<MigrationSummary[]> {
  const migrator = createMigrator(db);
  const { error, results } = await migrator.migrateToLatest();
  const summaries: MigrationSummary[] = (results ?? []).map((result) => {
    if (result.status === 'Success') {
      return { name: result.migrationName, status: 'executed' };
    }
    if (result.status === 'Error') {
      return { name: result.migrationName, status: 'error' };
    }
    return { name: result.migrationName, status: 'pending' };
  });
  if (error) {
    throw error instanceof Error ? error : new Error(String(error));
  }
  return summaries;
}

export async function rollbackLatest(db: Database): Promise<MigrationSummary[]> {
  const migrator = createMigrator(db);
  const { error, results } = await migrator.migrateDown();
  const summaries: MigrationSummary[] = (results ?? []).map((result) => {
    if (result.status === 'Success') {
      return { name: result.migrationName, status: 'executed' };
    }
    if (result.status === 'Error') {
      return { name: result.migrationName, status: 'error' };
    }
    return { name: result.migrationName, status: 'pending' };
  });
  if (error) {
    throw error instanceof Error ? error : new Error(String(error));
  }
  return summaries;
}

export async function getMigrationStatus(db: Database): Promise<MigrationSummary[]> {
  const migrator = createMigrator(db);
  const migrations = await migrator.getMigrations();
  return migrations.map((migration) => {
    if (migration.executedAt) {
      return {
        name: migration.name,
        status: 'executed',
        executedAt: migration.executedAt,
      };
    }
    return { name: migration.name, status: 'pending' };
  });
}
