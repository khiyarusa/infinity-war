import { Kysely, MysqlDialect, sql } from 'kysely';
import mysql from 'mysql2';
import type { AppConfig } from '../config/env.js';
import type { DB } from './types.js';

export type Database = Kysely<DB>;

export interface DatabaseConnection {
  host: string;
  port: number;
  user: string;
  password: string;
  database: string;
  poolSize: number;
}

export function connectionFromConfig(config: AppConfig): DatabaseConnection {
  if (config.DATABASE_URL) {
    return connectionFromUrl(config.DATABASE_URL, config.DB_POOL_SIZE);
  }
  return {
    host: config.DB_HOST,
    port: config.DB_PORT,
    user: config.DB_USER,
    password: config.DB_PASSWORD,
    database: config.DB_NAME,
    poolSize: config.DB_POOL_SIZE,
  };
}

export function connectionFromUrl(rawUrl: string, poolSize = 10): DatabaseConnection {
  const url = new URL(rawUrl);
  if (url.protocol !== 'mysql:') {
    throw new Error('DATABASE_URL must use the mysql:// protocol');
  }
  const database = decodeURIComponent(url.pathname.replace(/^\//, ''));
  if (!database) {
    throw new Error('DATABASE_URL must include a database name');
  }
  return {
    host: url.hostname || '127.0.0.1',
    port: url.port ? Number(url.port) : 3306,
    user: decodeURIComponent(url.username) || 'root',
    password: decodeURIComponent(url.password),
    database,
    poolSize,
  };
}

export function createDatabase(connection: DatabaseConnection): Database {
  const loopback = ['127.0.0.1', 'localhost', '::1'].includes(connection.host);
  const pool = mysql.createPool({
    host: connection.host,
    port: connection.port,
    user: connection.user,
    password: connection.password,
    database: connection.database,
    waitForConnections: true,
    connectionLimit: connection.poolSize,
    maxIdle: Math.max(1, Math.min(connection.poolSize, 5)),
    idleTimeout: 60_000,
    enableKeepAlive: true,
    keepAliveInitialDelay: 10_000,
    charset: 'utf8mb4',
    timezone: 'Z',
    supportBigNumbers: true,
    bigNumberStrings: false,
    multipleStatements: false,
    // MySQL 8 caching_sha2_password needs the server RSA key over plain TCP.
    // The key is only auto-retrieved for a strictly loopback database.
    allowPublicKeyRetrieval: loopback,
  });

  // Keep MySQL session time in UTC so DATETIME defaults, JS Dates, and
  // CURRENT_TIMESTAMP all describe the same instant regardless of host TZ.
  pool.on('connection', (rawConnection) => {
    rawConnection.query("SET time_zone = '+00:00'", () => undefined);
  });

  return new Kysely<DB>({
    dialect: new MysqlDialect({ pool }),
  });
}

export async function pingDatabase(db: Database): Promise<void> {
  await sql`SELECT 1`.execute(db);
}

export async function closeDatabase(db: Database): Promise<void> {
  await db.destroy();
}
