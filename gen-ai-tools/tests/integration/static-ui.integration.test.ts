import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp, type ComposedApp } from '../../src/composition-root.js';

describe('Static Alpine.js UI serving', () => {
  let composed: ComposedApp;

  beforeEach(async () => {
    composed = await createApp({
      config: { dbPath: ':memory:', nodeEnv: 'test' },
    });
  });

  afterEach(() => {
    composed.close();
  });

  it('serves index.html, self-hosted Alpine.js vendor bundle, and static JS/CSS assets', async () => {
    const html = await request(composed.app).get('/');
    expect(html.status).toBe(200);
    expect(html.headers['content-type']).toContain('text/html');
    expect(html.text).toContain('x-data="taskApp()"');
    expect(html.text).not.toContain('x-init="init()"');
    expect(html.text).not.toContain('demo-box');
    expect(html.text).not.toContain('password123');
    expect(html.text).toContain('/vendor/alpine.min.js');
    expect(html.headers['content-security-policy']).toContain("'unsafe-eval'");

    const alpine = await request(composed.app).get('/vendor/alpine.min.js');
    expect(alpine.status).toBe(200);
    expect(alpine.headers['content-type']).toContain('javascript');

    const apiJs = await request(composed.app).get('/api.js');
    expect(apiJs.status).toBe(200);

    const appJs = await request(composed.app).get('/app.js');
    expect(appJs.status).toBe(200);

    const css = await request(composed.app).get('/styles.css');
    expect(css.status).toBe(200);
    expect(css.headers['content-type']).toContain('text/css');
  });
});
