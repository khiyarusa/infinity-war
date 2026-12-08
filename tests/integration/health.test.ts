import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startHealthServer, type HealthHandle } from '../../src/app/health.js';
import { createTestContext, hasTestDatabase, type TestContext } from '../helpers/test-context.js';

const describeDb = hasTestDatabase() ? describe : describe.skip;

describeDb('health endpoint', () => {
  let ctx: TestContext;
  let health: HealthHandle;
  const port = 34_000 + Math.floor(Math.random() * 1_000);
  const baseUrl = `http://127.0.0.1:${port}`;

  beforeAll(async () => {
    ctx = await createTestContext(process.env.TEST_DATABASE_URL as string);
    health = startHealthServer('127.0.0.1', port, ctx.db, ctx.deps.logger);
    for (let attempt = 0; attempt < 50; attempt += 1) {
      try {
        await fetch(`${baseUrl}/healthz`);
        return;
      } catch {
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
    }
  });

  afterAll(async () => {
    await health?.close();
    await ctx?.close();
  });

  it('reports a healthy database connection', async () => {
    const response = await fetch(`${baseUrl}/healthz`);
    expect(response.status).toBe(200);
    const body = (await response.json()) as { status: string; service: string };
    expect(body.status).toBe('ok');
    expect(body.service).toBe('infinity-war');
  });

  it('rejects unknown health routes', async () => {
    const response = await fetch(`${baseUrl}/not-a-health-route`);
    expect(response.status).toBe(404);
  });
});
