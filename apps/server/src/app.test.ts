import { afterEach, expect, it } from 'vitest';
import { buildApp } from './app.js';
const apps: Awaited<ReturnType<typeof buildApp>>[] = [];
afterEach(async () => { await Promise.all(apps.splice(0).map((app) => app.close())); });
it('exposes liveness and keeps unknown API routes as 404', async () => {
  const app = await buildApp({ logger: false }); apps.push(app);
  expect((await app.inject('/health/live')).json()).toEqual({ status: 'ok' });
  expect((await app.inject('/api/v1/missing')).statusCode).toBe(404);
});
