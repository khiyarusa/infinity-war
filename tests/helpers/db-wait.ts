import mysql from 'mysql2/promise';
import { connectionFromUrl } from '../../src/database/client.js';

export async function waitForDatabase(
  databaseUrl: string,
  attempts = 20,
  delayMs = 500,
): Promise<void> {
  const connection = connectionFromUrl(databaseUrl, 1);
  let lastError: unknown;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    const handle = await mysql
      .createConnection({
        host: connection.host,
        port: connection.port,
        user: connection.user,
        password: connection.password,
        database: connection.database,
        connectTimeout: 2_000,
        allowPublicKeyRetrieval: ['127.0.0.1', 'localhost', '::1'].includes(connection.host),
      })
      .catch((error: unknown) => {
        lastError = error;
        return null;
      });
    if (handle) {
      await handle.ping();
      await handle.end();
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, delayMs));
  }
  throw new Error(`Test database is not reachable: ${String(lastError)}`);
}
