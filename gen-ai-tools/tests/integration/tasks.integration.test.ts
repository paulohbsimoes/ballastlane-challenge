import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp, type ComposedApp } from '../../src/composition-root.js';

describe('Tasks API integration', () => {
  let composed: ComposedApp;
  let aliceToken: string;
  let bobToken: string;

  beforeEach(async () => {
    composed = await createApp({
      config: { dbPath: ':memory:', seedDemoData: false, nodeEnv: 'test', jwtSecret: 'test-secret-123456' },
    });

    const alice = await request(composed.app).post('/api/auth/register').send({
      name: 'Alice',
      email: 'alice@example.com',
      password: 'password123',
    });
    const bob = await request(composed.app).post('/api/auth/register').send({
      name: 'Bob',
      email: 'bob@example.com',
      password: 'password123',
    });
    aliceToken = alice.body.token;
    bobToken = bob.body.token;
  });

  afterEach(() => {
    composed.close();
  });

  it('supports full task CRUD lifecycle, filtering, search, sorting, and pagination', async () => {
    // Create with minimal defaults
    const t1Res = await request(composed.app)
      .post('/api/tasks')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ title: 'Minimal task' });
    expect(t1Res.status).toBe(201);
    expect(t1Res.body.data).toMatchObject({
      title: 'Minimal task',
      description: '',
      status: 'todo',
      due_date: null,
    });

    // Create with full fields
    const t2Res = await request(composed.app)
      .post('/api/tasks')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({
        title: 'Release 100% tested API',
        description: 'Run full suite',
        status: 'in_progress',
        due_date: '2026-12-05',
      });
    expect(t2Res.status).toBe(201);

    const t3Res = await request(composed.app)
      .post('/api/tasks')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({
        title: 'Earlier milestone',
        description: 'Prepare staging',
        status: 'todo',
        due_date: '2026-12-01',
      });
    expect(t3Res.status).toBe(201);

    const t1Id = t1Res.body.data.id;
    const t2Id = t2Res.body.data.id;
    const t3Id = t3Res.body.data.id;

    // Get single task
    const getRes = await request(composed.app)
      .get(`/api/tasks/${t2Id}`)
      .set('Authorization', `Bearer ${aliceToken}`);
    expect(getRes.status).toBe(200);
    expect(getRes.body.data.title).toBe('Release 100% tested API');

    // List sorted by due_date_asc (null last)
    const sorted = await request(composed.app)
      .get('/api/tasks?sort=due_date_asc')
      .set('Authorization', `Bearer ${aliceToken}`);
    expect(sorted.status).toBe(200);
    expect(sorted.body.meta).toEqual({ total: 3, limit: 50, offset: 0 });
    expect(sorted.body.data.map((t: { id: string }) => t.id)).toEqual([t3Id, t2Id, t1Id]);

    // Filter by status + search with literal %
    const searched = await request(composed.app)
      .get('/api/tasks?status=in_progress&search=100%25')
      .set('Authorization', `Bearer ${aliceToken}`);
    expect(searched.status).toBe(200);
    expect(searched.body.data).toHaveLength(1);
    expect(searched.body.data[0].id).toBe(t2Id);

    // Pagination
    const paged = await request(composed.app)
      .get('/api/tasks?sort=due_date_asc&limit=1&offset=1')
      .set('Authorization', `Bearer ${aliceToken}`);
    expect(paged.status).toBe(200);
    expect(paged.body.meta).toEqual({ total: 3, limit: 1, offset: 1 });
    expect(paged.body.data[0].id).toBe(t2Id);

    // PUT full replace
    const putRes = await request(composed.app)
      .put(`/api/tasks/${t1Id}`)
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({
        title: 'Replaced title',
        description: 'Replaced description',
        status: 'in_progress',
        due_date: '2026-12-20',
      });
    expect(putRes.status).toBe(200);
    expect(putRes.body.data).toMatchObject({
      title: 'Replaced title',
      description: 'Replaced description',
      status: 'in_progress',
      due_date: '2026-12-20',
    });

    // PATCH partial update & clearing due_date to null
    const patchRes = await request(composed.app)
      .patch(`/api/tasks/${t1Id}`)
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ status: 'done', due_date: null });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.status).toBe('done');
    expect(patchRes.body.data.due_date).toBeNull();
    expect(patchRes.body.data.title).toBe('Replaced title');

    // DELETE returns 204 then 404
    const delRes = await request(composed.app)
      .delete(`/api/tasks/${t1Id}`)
      .set('Authorization', `Bearer ${aliceToken}`);
    expect(delRes.status).toBe(204);

    const afterDel = await request(composed.app)
      .get(`/api/tasks/${t1Id}`)
      .set('Authorization', `Bearer ${aliceToken}`);
    expect(afterDel.status).toBe(404);
  });

  it('enforces strict cross-user ownership isolation (returns 404)', async () => {
    const created = await request(composed.app)
      .post('/api/tasks')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ title: 'Alice secret task' });
    const taskId = created.body.data.id;

    // Bob's list does not contain Alice's task
    const bobList = await request(composed.app)
      .get('/api/tasks')
      .set('Authorization', `Bearer ${bobToken}`);
    expect(bobList.status).toBe(200);
    expect(bobList.body.data).toEqual([]);

    // Bob cannot GET, PUT, PATCH, or DELETE Alice's task -> 404
    expect(
      (await request(composed.app).get(`/api/tasks/${taskId}`).set('Authorization', `Bearer ${bobToken}`)).status,
    ).toBe(404);
    expect(
      (
        await request(composed.app)
          .put(`/api/tasks/${taskId}`)
          .set('Authorization', `Bearer ${bobToken}`)
          .send({ title: 'Hack', description: '', status: 'done', due_date: null })
      ).status,
    ).toBe(404);
    expect(
      (
        await request(composed.app)
          .patch(`/api/tasks/${taskId}`)
          .set('Authorization', `Bearer ${bobToken}`)
          .send({ title: 'Hack' })
      ).status,
    ).toBe(404);
    expect(
      (await request(composed.app).delete(`/api/tasks/${taskId}`).set('Authorization', `Bearer ${bobToken}`)).status,
    ).toBe(404);
  });

  it('handles validation and edge cases cleanly with 400 errors', async () => {
    const created = await request(composed.app)
      .post('/api/tasks')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ title: 'Edge case target' });
    const taskId = created.body.data.id;

    // Impossible calendar date
    const badDate = await request(composed.app)
      .post('/api/tasks')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ title: 'Bad date', due_date: '2026-02-30' });
    expect(badDate.status).toBe(400);
    expect(badDate.body.error.code).toBe('VALIDATION_ERROR');

    // Invalid UUID
    const badId = await request(composed.app)
      .get('/api/tasks/not-a-uuid')
      .set('Authorization', `Bearer ${aliceToken}`);
    expect(badId.status).toBe(400);
    expect(badId.body.error.code).toBe('VALIDATION_ERROR');

    // Empty PATCH body
    const emptyPatch = await request(composed.app)
      .patch(`/api/tasks/${taskId}`)
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({});
    expect(emptyPatch.status).toBe(400);
    expect(emptyPatch.body.error.code).toBe('VALIDATION_ERROR');

    // Malformed JSON
    const badJson = await request(composed.app)
      .post('/api/tasks')
      .set('Authorization', `Bearer ${aliceToken}`)
      .set('Content-Type', 'application/json')
      .send('{bad json');
    expect(badJson.status).toBe(400);
    expect(badJson.body.error.code).toBe('INVALID_JSON');

    // Oversized JSON payload (>16kb)
    const tooLarge = await request(composed.app)
      .post('/api/tasks')
      .set('Authorization', `Bearer ${aliceToken}`)
      .send({ title: 'Oversized', description: 'x'.repeat(20 * 1024) });
    expect(tooLarge.status).toBe(413);
    expect(tooLarge.body.error.code).toBe('PAYLOAD_TOO_LARGE');
  });
});
