import { createServer } from 'node:http';
import type { Server } from 'node:http';
import type { Database } from '../database/client.js';
import { pingDatabase } from '../database/client.js';
import type { Logger } from '../shared/logger.js';

export interface HealthHandle {
  close(): Promise<void>;
}

export function startHealthServer(
  host: string,
  port: number,
  db: Database,
  logger: Logger,
): HealthHandle {
  if (port === 0) {
    logger.info('health endpoint disabled (HEALTH_PORT=0)');
    return { close: async () => undefined };
  }

  const server: Server = createServer(async (request, response) => {
    const url = request.url?.split('?')[0] ?? '/';
    if (request.method !== 'GET' || (url !== '/healthz' && url !== '/readyz')) {
      response.writeHead(404, { 'content-type': 'application/json' });
      response.end(JSON.stringify({ error: 'not_found' }));
      return;
    }

    try {
      await pingDatabase(db);
      response.writeHead(200, {
        'content-type': 'application/json',
        'cache-control': 'no-store',
      });
      response.end(
        JSON.stringify({
          status: 'ok',
          service: 'infinity-war',
          uptimeSeconds: Math.floor(process.uptime()),
          timestamp: new Date().toISOString(),
        }),
      );
    } catch (error) {
      logger.error({ err: error }, 'health check database probe failed');
      response.writeHead(503, {
        'content-type': 'application/json',
        'cache-control': 'no-store',
      });
      response.end(JSON.stringify({ status: 'unhealthy' }));
    }
  });

  server.on('error', (error) => {
    logger.fatal({ err: error }, 'health endpoint failed to listen');
    process.exit(1);
  });

  server.listen(port, host, () => {
    logger.info({ host, port }, 'health endpoint listening');
  });

  return {
    close: async () => {
      server.closeIdleConnections();
      await new Promise<void>((resolve) => {
        server.close(() => resolve());
      });
    },
  };
}
