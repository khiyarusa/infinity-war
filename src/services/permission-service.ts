import { sql } from 'kysely';
import type { AppConfig } from '../config/env.js';
import type { Database } from '../database/client.js';
import { ForbiddenError, NotFoundError, ValidationError } from '../shared/errors.js';
import type { Logger } from '../shared/logger.js';

export type RoleCode = 'owner' | 'admin' | 'uploader';

export interface AdminEntry {
  userId: number;
  username: string | null;
  firstName: string;
  roles: RoleCode[];
  createdAt: Date;
}

export interface AdminActionLog {
  id: number;
  actorId: number;
  action: string;
  targetType: string | null;
  targetId: string | null;
  details: string | null;
  createdAt: Date;
}

export class PermissionService {
  constructor(
    private readonly db: Database,
    private readonly config: AppConfig,
    private readonly logger: Logger,
  ) {}

  async getRoleCodes(userId: number): Promise<RoleCode[]> {
    const rows = await this.db
      .selectFrom('user_roles as ur')
      .innerJoin('roles as r', 'r.id', 'ur.role_id')
      .select('r.code')
      .where('ur.user_id', '=', userId)
      .where('r.code', 'in', ['owner', 'admin', 'uploader'])
      .execute();
    return rows.map((row) => row.code as RoleCode);
  }

  async getPermissions(userId: number): Promise<Set<string>> {
    const rows = await this.db
      .selectFrom('user_roles as ur')
      .innerJoin('role_permissions as rp', 'rp.role_id', 'ur.role_id')
      .select('rp.permission_code')
      .where('ur.user_id', '=', userId)
      .execute();
    return new Set(rows.map((row) => row.permission_code));
  }

  async hasPermission(userId: number, permission: string): Promise<boolean> {
    const row = await this.db
      .selectFrom('user_roles as ur')
      .innerJoin('role_permissions as rp', 'rp.role_id', 'ur.role_id')
      .select('rp.permission_code')
      .where('ur.user_id', '=', userId)
      .where('rp.permission_code', '=', permission)
      .executeTakeFirst();
    return Boolean(row);
  }

  async requirePermission(userId: number, permission: string): Promise<void> {
    const allowed = await this.hasPermission(userId, permission);
    if (!allowed) {
      throw new ForbiddenError(
        `User ${userId} lacks permission ${permission}`,
        'شما اجازه انجام این عملیات را ندارید.',
      );
    }
  }

  async isOwner(userId: number): Promise<boolean> {
    const roles = await this.getRoleCodes(userId);
    return roles.includes('owner');
  }

  async isAdmin(userId: number): Promise<boolean> {
    const roles = await this.getRoleCodes(userId);
    return roles.includes('owner') || roles.includes('admin');
  }

  async requireOwner(userId: number): Promise<void> {
    if (!(await this.isOwner(userId))) {
      throw new ForbiddenError(
        `User ${userId} is not the owner`,
        'این عملیات فقط توسط مالک ربات قابل انجام است.',
      );
    }
  }

  async addAdmin(actorId: number, targetId: number): Promise<void> {
    await this.requireOwner(actorId);
    if (!Number.isSafeInteger(targetId) || targetId === 0) {
      throw new ValidationError('Invalid Telegram user ID', 'شناسه تلگرام نامعتبر است.');
    }
    const target = await this.db
      .selectFrom('users')
      .select(['telegram_id', 'first_name'])
      .where('telegram_id', '=', targetId)
      .executeTakeFirst();
    if (!target) {
      throw new NotFoundError(
        'Target user has not registered with the bot',
        'این کاربر هنوز ربات را استارت نکرده است. ابتدا باید /start را در ربات بزند.',
      );
    }

    const role = await this.getRoleByCode('admin');
    await this.db.transaction().execute(async (trx) => {
      await trx
        .insertInto('user_roles')
        .values({ user_id: targetId, role_id: role.id, granted_by: actorId })
        .ignore()
        .execute();
      await this.writeAction(trx, actorId, 'admin.add', 'user', String(targetId), {
        targetName: target.first_name,
      });
    });
  }

  async removeAdmin(actorId: number, targetId: number): Promise<void> {
    await this.requireOwner(actorId);
    if (targetId === actorId) {
      throw new ValidationError(
        'Owner cannot remove their own access',
        'مالک نمی‌تواند دسترسی خودش را حذف کند.',
      );
    }
    if (await this.isOwner(targetId)) {
      throw new ForbiddenError('Owner role cannot be removed', 'نقش مالک قابل حذف نیست.');
    }

    const role = await this.getRoleByCode('admin');
    await this.db.transaction().execute(async (trx) => {
      const result = await trx
        .deleteFrom('user_roles')
        .where('user_id', '=', targetId)
        .where('role_id', '=', role.id)
        .executeTakeFirst();
      if (Number(result.numDeletedRows) === 0) {
        throw new NotFoundError('Administrator was not found', 'این کاربر مدیر نیست.');
      }
      await this.writeAction(trx, actorId, 'admin.remove', 'user', String(targetId), null);
    });
  }

  async listAdmins(): Promise<AdminEntry[]> {
    const rows = await this.db
      .selectFrom('user_roles as ur')
      .innerJoin('roles as r', 'r.id', 'ur.role_id')
      .innerJoin('users as u', 'u.telegram_id', 'ur.user_id')
      .select(['u.telegram_id', 'u.username', 'u.first_name', 'r.code', 'ur.created_at'])
      .where('r.code', 'in', ['owner', 'admin'])
      .orderBy('ur.created_at', 'asc')
      .execute();

    const entries = new Map<number, AdminEntry>();
    for (const row of rows) {
      const existing = entries.get(row.telegram_id);
      if (existing) {
        if (!existing.roles.includes(row.code as RoleCode)) {
          existing.roles.push(row.code as RoleCode);
        }
        continue;
      }
      entries.set(row.telegram_id, {
        userId: row.telegram_id,
        username: row.username,
        firstName: row.first_name,
        roles: [row.code as RoleCode],
        createdAt: row.created_at,
      });
    }
    return [...entries.values()];
  }

  async syncConfiguredAdmins(): Promise<void> {
    if (this.config.OWNER_TELEGRAM_ID) {
      await this.ensureSystemUser(this.config.OWNER_TELEGRAM_ID);
      await this.assignRole(this.config.OWNER_TELEGRAM_ID, 'owner', null);
      this.logger.info({ userId: this.config.OWNER_TELEGRAM_ID }, 'owner role synchronized');
    }

    for (const adminId of this.config.ADMIN_TELEGRAM_IDS) {
      if (adminId === this.config.OWNER_TELEGRAM_ID) continue;
      await this.ensureSystemUser(adminId);
      await this.assignRole(adminId, 'admin', null);
      this.logger.info({ userId: adminId }, 'admin role synchronized');
    }
  }

  async getRoleTitleFa(userId: number): Promise<string> {
    const roles = await this.getRoleCodes(userId);
    if (roles.includes('owner')) return 'مالک';
    if (roles.includes('admin')) return 'مدیر';
    if (roles.includes('uploader')) return 'آپلودر';
    return 'کاربر';
  }

  async writeAction(
    executor: Database,
    actorId: number,
    action: string,
    targetType: string | null,
    targetId: string | null,
    details: unknown,
  ): Promise<void> {
    await executor
      .insertInto('admin_actions')
      .values({
        actor_id: actorId,
        action,
        target_type: targetType,
        target_id: targetId,
        details: details === null || details === undefined ? null : JSON.stringify(details),
      })
      .execute();
  }

  async logAction(
    actorId: number,
    action: string,
    targetType: string | null,
    targetId: string | null,
    details: unknown,
  ): Promise<void> {
    await this.writeAction(this.db, actorId, action, targetType, targetId, details);
  }

  async getRecentActions(limit = 10): Promise<AdminActionLog[]> {
    const rows = await this.db
      .selectFrom('admin_actions')
      .selectAll()
      .orderBy('created_at', 'desc')
      .limit(limit)
      .execute();
    return rows.map((row) => ({
      id: row.id,
      actorId: row.actor_id,
      action: row.action,
      targetType: row.target_type,
      targetId: row.target_id,
      details: row.details,
      createdAt: row.created_at,
    }));
  }

  private async getRoleByCode(code: RoleCode): Promise<{ id: number }> {
    const role = await this.db
      .selectFrom('roles')
      .select('id')
      .where('code', '=', code)
      .executeTakeFirst();
    if (!role) {
      throw new Error(`Role "${code}" is missing from the database seed`);
    }
    return role;
  }

  private async assignRole(
    userId: number,
    code: RoleCode,
    grantedBy: number | null,
  ): Promise<void> {
    const role = await this.getRoleByCode(code);
    await this.db
      .insertInto('user_roles')
      .values({ user_id: userId, role_id: role.id, granted_by: grantedBy })
      .ignore()
      .execute();
  }

  private async ensureSystemUser(userId: number): Promise<void> {
    await this.db.transaction().execute(async (trx) => {
      await sql`
        INSERT IGNORE INTO users (telegram_id, first_name) VALUES (${userId}, 'Administrator')
      `.execute(trx);
      await sql`
        INSERT IGNORE INTO player_profiles (user_id) VALUES (${userId})
      `.execute(trx);
    });
  }
}
