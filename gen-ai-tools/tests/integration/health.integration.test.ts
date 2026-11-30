import { afterEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp, type ComposedApp } from '../../src/composition-root.js';

describe('Health integration', () => {
  let composed: ComposedApp | undefined;

  afterEach(() => {
    composed?.close();
    composed = undefined;
  });

  it('returns 200 ok on GET /api/health and 404 JSON on unknown /api route', async () => {
    composed = await createApp({
      config: { dbPath: ':memory:', seedDemoData: false, nodeEnv: 'test' },
    });

    const health = await request(composed.app).get('/api/health');
    expect(health.status).toBe(200);
    expect(health.body).toEqual({ status: 'ok' });

    const missing = await request(composed.app).get('/api/unknown-route');
    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe('NOT_FOUND');
  });
});
