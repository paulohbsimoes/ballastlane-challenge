import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { z } from 'zod';
import { createHttpApp } from '../../../src/crosscut/http/create-http-app.js';
import { createAuthMiddleware, type AuthenticatedRequest } from '../../../src/crosscut/http/auth.middleware.js';
import { apiNotFoundHandler, errorHandler } from '../../../src/crosscut/http/error-handler.js';
import { parseBody } from '../../../src/crosscut/http/validate.middleware.js';
import { JwtTokenService } from '../../../src/crosscut/security/jwt-token-service.js';
import { ConflictError, NotFoundError } from '../../../src/domain/errors.js';
import type { User } from '../../../src/domain/user.js';
import type { UserRepository } from '../../../src/crosscut/ports/user-repository.port.js';

function createFakeUserRepo(users: User[]): UserRepository {
  return {
    findByEmail: (email) => users.find((u) => u.email === email) ?? null,
    findById: (id) => users.find((u) => u.id === id) ?? null,
    create: (u) => {
      users.push(u);
    },
  };
}

describe('HTTP crosscut middleware', () => {
  it('handles health, auth checks, Zod validation, malformed JSON, domain errors, and 500s', async () => {
    const tokenService = new JwtTokenService('test-secret-123456', '1h');
    const existingUser: User = {
      id: 'u-1',
      name: 'Alice',
      email: 'alice@example.com',
      passwordHash: 'h',
      createdAt: '2026-11-30T10:00:00.000Z',
    };
    const auth = createAuthMiddleware(tokenService, createFakeUserRepo([existingUser]));

    const app = createHttpApp();
    app.get('/api/protected', auth, (req: AuthenticatedRequest, res) => {
      res.json({ user: req.user });
    });
    app.post('/api/validate', (req, res) => {
      const body = parseBody(z.object({ title: z.string().min(1) }), req.body);
      res.json(body);
    });
    app.get('/api/conflict', () => {
      throw new ConflictError('Already exists');
    });
    app.get('/api/missing', () => {
      throw new NotFoundError('Task not found');
    });
    app.get('/api/boom', () => {
      throw new Error('secret database stack trace');
    });
    app.use('/api', apiNotFoundHandler);
    app.use(errorHandler);

    // Health
    const health = await request(app).get('/api/health');
    expect(health.status).toBe(200);
    expect(health.body).toEqual({ status: 'ok' });

    // Auth missing
    const noAuth = await request(app).get('/api/protected');
    expect(noAuth.status).toBe(401);
    expect(noAuth.body.error.code).toBe('UNAUTHORIZED');

    // Auth deleted user
    const staleToken = tokenService.sign({ userId: 'deleted-user', email: 'gone@example.com' });
    const staleRes = await request(app)
      .get('/api/protected')
      .set('Authorization', `Bearer ${staleToken}`);
    expect(staleRes.status).toBe(401);

    // Auth valid
    const validToken = tokenService.sign({ userId: 'u-1', email: 'alice@example.com' });
    const okAuth = await request(app)
      .get('/api/protected')
      .set('Authorization', `Bearer ${validToken}`);
    expect(okAuth.status).toBe(200);
    expect(okAuth.body.user).toEqual({ userId: 'u-1', email: 'alice@example.com' });

    // Zod validation error
    const badBody = await request(app).post('/api/validate').send({ title: '' });
    expect(badBody.status).toBe(400);
    expect(badBody.body.error.code).toBe('VALIDATION_ERROR');
    expect(badBody.body.error.details[0].field).toBe('title');

    // Malformed JSON
    const badJson = await request(app)
      .post('/api/validate')
      .set('Content-Type', 'application/json')
      .send('{"title":');
    expect(badJson.status).toBe(400);
    expect(badJson.body.error.code).toBe('INVALID_JSON');

    // Payload too large (>16kb)
    const oversized = await request(app)
      .post('/api/validate')
      .send({ title: 'a'.repeat(20 * 1024) });
    expect(oversized.status).toBe(413);
    expect(oversized.body).toEqual({
      error: {
        code: 'PAYLOAD_TOO_LARGE',
        message: 'Request body exceeds 16kb limit',
      },
    });

    // Domain errors
    const conflict = await request(app).get('/api/conflict');
    expect(conflict.status).toBe(409);
    expect(conflict.body.error.code).toBe('CONFLICT');

    const missing = await request(app).get('/api/missing');
    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe('NOT_FOUND');

    // Unknown /api route
    const unknownApi = await request(app).get('/api/does-not-exist');
    expect(unknownApi.status).toBe(404);
    expect(unknownApi.body.error.code).toBe('NOT_FOUND');

    // Unexpected 500 does not leak internal error message
    const boom = await request(app).get('/api/boom');
    expect(boom.status).toBe(500);
    expect(boom.body.error.code).toBe('INTERNAL_ERROR');
    expect(boom.body.error.message).not.toContain('secret database stack trace');
  });
});
