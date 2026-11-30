import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp, type ComposedApp } from '../../src/composition-root.js';

describe('Auth API integration', () => {
  let composed: ComposedApp;

  beforeEach(async () => {
    composed = await createApp({
      config: { dbPath: ':memory:', seedDemoData: false, nodeEnv: 'test', jwtSecret: 'test-secret-123456' },
    });
  });

  afterEach(() => {
    composed.close();
  });

  it('registers, prevents duplicate email (case-insensitive), logs in, and resolves /api/auth/me', async () => {
    const reg = await request(composed.app).post('/api/auth/register').send({
      name: 'Alice',
      email: 'Alice@Example.com',
      password: 'password123',
    });
    expect(reg.status).toBe(201);
    expect(reg.body.token).toBeTypeOf('string');
    expect(reg.body.user.email).toBe('alice@example.com');
    expect(reg.body.user.password_hash).toBeUndefined();

    // Duplicate email (different casing) -> 409
    const dup = await request(composed.app).post('/api/auth/register').send({
      name: 'Alice 2',
      email: 'alice@example.com',
      password: 'password123',
    });
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('CONFLICT');

    // Login success
    const login = await request(composed.app).post('/api/auth/login').send({
      email: 'ALICE@EXAMPLE.COM',
      password: 'password123',
    });
    expect(login.status).toBe(200);
    expect(login.body.token).toBeTypeOf('string');

    // Login wrong password vs unknown email return identical 401 message
    const wrongPass = await request(composed.app).post('/api/auth/login').send({
      email: 'alice@example.com',
      password: 'wrong-password',
    });
    const wrongEmail = await request(composed.app).post('/api/auth/login').send({
      email: 'nobody@example.com',
      password: 'password123',
    });
    expect(wrongPass.status).toBe(401);
    expect(wrongEmail.status).toBe(401);
    expect(wrongPass.body.error.message).toBe(wrongEmail.body.error.message);

    // /api/auth/me with valid token
    const me = await request(composed.app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${login.body.token}`);
    expect(me.status).toBe(200);
    expect(me.body.user.email).toBe('alice@example.com');

    // /api/auth/me without token -> 401
    const unauth = await request(composed.app).get('/api/auth/me');
    expect(unauth.status).toBe(401);
  });

  it('rejects expired JWT tokens on /api/auth/me', async () => {
    composed.close();
    composed = await createApp({
      config: {
        dbPath: ':memory:',
        seedDemoData: false,
        nodeEnv: 'test',
        jwtSecret: 'test-secret-123456',
        jwtExpiresIn: '-1s',
      },
    });

    const reg = await request(composed.app).post('/api/auth/register').send({
      name: 'Expired',
      email: 'expired@example.com',
      password: 'password123',
    });
    const me = await request(composed.app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${reg.body.token}`);
    expect(me.status).toBe(401);
    expect(me.body.error.code).toBe('UNAUTHORIZED');
  });
});
