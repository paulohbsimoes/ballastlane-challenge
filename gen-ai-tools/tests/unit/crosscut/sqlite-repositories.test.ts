import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { DatabaseSync } from 'node:sqlite';
import { openDatabase } from '../../../src/crosscut/persistence/database.js';
import { SqliteUserRepository } from '../../../src/crosscut/persistence/sqlite-user.repository.js';
import { SqliteTaskRepository } from '../../../src/crosscut/persistence/sqlite-task.repository.js';
import { seedDemoData } from '../../../src/crosscut/persistence/seed.js';
import { ScryptPasswordHasher } from '../../../src/crosscut/security/scrypt-password-hasher.js';
import { SystemClock } from '../../../src/crosscut/system/system-clock.js';
import { UuidGenerator } from '../../../src/crosscut/system/uuid-generator.js';
import { ConflictError } from '../../../src/domain/errors.js';
import { createTaskEntity } from '../../../src/domain/task.js';

describe('SQLite persistence adapters', () => {
  let db: DatabaseSync;
  let userRepo: SqliteUserRepository;
  let taskRepo: SqliteTaskRepository;

  beforeEach(() => {
    db = openDatabase(':memory:');
    userRepo = new SqliteUserRepository(db);
    taskRepo = new SqliteTaskRepository(db);
  });

  afterEach(() => {
    db.close();
  });

  it('creates and finds users and maps duplicate email constraint to ConflictError', () => {
    const user = {
      id: 'u-1',
      name: 'Alice',
      email: 'alice@example.com',
      passwordHash: 'salt:hash',
      createdAt: '2026-11-30T10:00:00.000Z',
    };
    userRepo.create(user);

    expect(userRepo.findByEmail('alice@example.com')).toEqual(user);
    expect(userRepo.findById('u-1')).toEqual(user);
    expect(userRepo.findById('missing')).toBeNull();

    expect(() =>
      userRepo.create({ ...user, id: 'u-2' }),
    ).toThrow(ConflictError);
  });

  it('enforces per-user isolation, LIKE escaping, null-last sorting, and pagination', () => {
    userRepo.create({
      id: 'u-1',
      name: 'Alice',
      email: 'alice@example.com',
      passwordHash: 'h',
      createdAt: '2026-11-30T10:00:00.000Z',
    });
    userRepo.create({
      id: 'u-2',
      name: 'Bob',
      email: 'bob@example.com',
      passwordHash: 'h',
      createdAt: '2026-11-30T10:00:00.000Z',
    });

    const t1 = createTaskEntity({
      id: 't-1',
      userId: 'u-1',
      title: '100% coverage',
      description: 'Finish unit tests',
      status: 'todo',
      dueDate: '2026-12-10',
      nowIso: '2026-11-30T10:01:00.000Z',
    });
    const t2 = createTaskEntity({
      id: 't-2',
      userId: 'u-1',
      title: 'No due date task',
      description: 'Backlog item',
      status: 'in_progress',
      dueDate: null,
      nowIso: '2026-11-30T10:02:00.000Z',
    });
    const t3 = createTaskEntity({
      id: 't-3',
      userId: 'u-1',
      title: 'Earlier deadline',
      description: 'Urgent',
      status: 'todo',
      dueDate: '2026-12-01',
      nowIso: '2026-11-30T10:03:00.000Z',
    });
    const bobTask = createTaskEntity({
      id: 't-4',
      userId: 'u-2',
      title: 'Bob private 100% task',
      status: 'todo',
      dueDate: '2026-11-29',
      nowIso: '2026-11-30T10:04:00.000Z',
    });

    taskRepo.create(t1);
    taskRepo.create(t2);
    taskRepo.create(t3);
    taskRepo.create(bobTask);

    // Ownership isolation
    expect(taskRepo.findByIdForUser('t-4', 'u-1')).toBeNull();
    expect(taskRepo.deleteForUser('t-4', 'u-1')).toBe(false);

    // Sort due_date_asc puts NULL last
    const asc = taskRepo.listForUser({
      userId: 'u-1',
      sort: 'due_date_asc',
      limit: 50,
      offset: 0,
    });
    expect(asc.total).toBe(3);
    expect(asc.items.map((t) => t.id)).toEqual(['t-3', 't-1', 't-2']);

    // Sort due_date_desc also puts NULL last
    const desc = taskRepo.listForUser({
      userId: 'u-1',
      sort: 'due_date_desc',
      limit: 50,
      offset: 0,
    });
    expect(desc.items.map((t) => t.id)).toEqual(['t-1', 't-3', 't-2']);

    // Escapes literal % in search
    const pct = taskRepo.listForUser({
      userId: 'u-1',
      search: '100%',
      sort: 'created_at_desc',
      limit: 50,
      offset: 0,
    });
    expect(pct.total).toBe(1);
    expect(pct.items[0]?.id).toBe('t-1');

    // Pagination + status filter
    const paged = taskRepo.listForUser({
      userId: 'u-1',
      status: 'todo',
      sort: 'due_date_asc',
      limit: 1,
      offset: 1,
    });
    expect(paged.total).toBe(2);
    expect(paged.items.map((t) => t.id)).toEqual(['t-1']);
  });

  it('seeds Alice and Bob demo data idempotently', async () => {
    const deps = {
      userRepository: userRepo,
      taskRepository: taskRepo,
      passwordHasher: new ScryptPasswordHasher(),
      idGenerator: new UuidGenerator(),
      clock: new SystemClock(),
    };

    await seedDemoData(deps);
    await seedDemoData(deps);

    const alice = userRepo.findByEmail('alice@example.com');
    const bob = userRepo.findByEmail('bob@example.com');
    expect(alice).not.toBeNull();
    expect(bob).not.toBeNull();

    const aliceTasks = taskRepo.listForUser({
      userId: alice!.id,
      sort: 'created_at_desc',
      limit: 50,
      offset: 0,
    });
    const bobTasks = taskRepo.listForUser({
      userId: bob!.id,
      sort: 'created_at_desc',
      limit: 50,
      offset: 0,
    });
    expect(aliceTasks.total).toBe(3);
    expect(bobTasks.total).toBe(2);
  });
});
