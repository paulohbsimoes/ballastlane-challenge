import { describe, expect, it } from 'vitest';
import {
  ConflictError,
  DomainValidationError,
  NotFoundError,
  UnauthorizedError,
} from '../../../src/domain/errors.js';
import { normalizeEmail, toPublicUser, type User } from '../../../src/domain/user.js';
import {
  applyTaskUpdate,
  createTaskEntity,
  isValidCalendarDate,
  toTaskDto,
} from '../../../src/domain/task.js';

describe('Domain errors', () => {
  it('sets expected error codes and messages', () => {
    const valErr = new DomainValidationError('Bad input', [{ field: 'title', message: 'Required' }]);
    expect(valErr.code).toBe('VALIDATION_ERROR');
    expect(valErr.details).toEqual([{ field: 'title', message: 'Required' }]);
    expect(new UnauthorizedError().code).toBe('UNAUTHORIZED');
    expect(new NotFoundError('Task not found').code).toBe('NOT_FOUND');
    expect(new ConflictError('Duplicate').code).toBe('CONFLICT');
  });
});

describe('User domain', () => {
  it('normalizes emails by trimming and lowercasing', () => {
    expect(normalizeEmail('  Alice.Smith@Example.COM  ')).toBe('alice.smith@example.com');
  });

  it('projects PublicUser without passwordHash', () => {
    const user: User = {
      id: 'u-1',
      name: 'Alice',
      email: 'alice@example.com',
      passwordHash: 'secret-hash',
      createdAt: '2026-11-30T10:00:00.000Z',
    };
    expect(toPublicUser(user)).toEqual({
      id: 'u-1',
      name: 'Alice',
      email: 'alice@example.com',
      created_at: '2026-11-30T10:00:00.000Z',
    });
  });
});

describe('Task domain', () => {
  it('validates real calendar YYYY-MM-DD dates and rejects impossible ones', () => {
    expect(isValidCalendarDate('2026-11-30')).toBe(true);
    expect(isValidCalendarDate('2024-02-29')).toBe(true);
    expect(isValidCalendarDate('2026-02-29')).toBe(false);
    expect(isValidCalendarDate('2026-02-30')).toBe(false);
    expect(isValidCalendarDate('2026-13-01')).toBe(false);
    expect(isValidCalendarDate('2026-1-5')).toBe(false);
    expect(isValidCalendarDate('not-a-date')).toBe(false);
  });

  it('creates task with defaults and serializes snake_case DTO', () => {
    const task = createTaskEntity({
      id: 't-1',
      userId: 'u-1',
      title: '  Ship MVP  ',
      nowIso: '2026-11-30T12:00:00.000Z',
    });

    expect(task).toEqual({
      id: 't-1',
      userId: 'u-1',
      title: 'Ship MVP',
      description: '',
      status: 'todo',
      dueDate: null,
      createdAt: '2026-11-30T12:00:00.000Z',
      updatedAt: '2026-11-30T12:00:00.000Z',
    });

    expect(toTaskDto(task)).toEqual({
      id: 't-1',
      user_id: 'u-1',
      title: 'Ship MVP',
      description: '',
      status: 'todo',
      due_date: null,
      created_at: '2026-11-30T12:00:00.000Z',
      updated_at: '2026-11-30T12:00:00.000Z',
    });
  });

  it('throws DomainValidationError for blank title or invalid dueDate', () => {
    expect(() =>
      createTaskEntity({
        id: 't-1',
        userId: 'u-1',
        title: '   ',
        nowIso: '2026-11-30T12:00:00.000Z',
      }),
    ).toThrow(DomainValidationError);

    expect(() =>
      createTaskEntity({
        id: 't-1',
        userId: 'u-1',
        title: 'Valid',
        dueDate: '2026-02-30',
        nowIso: '2026-11-30T12:00:00.000Z',
      }),
    ).toThrow(DomainValidationError);
  });

  it('applies partial updates, clears dueDate with null, and rejects empty patch', () => {
    const existing = createTaskEntity({
      id: 't-1',
      userId: 'u-1',
      title: 'Original',
      description: 'Details',
      status: 'todo',
      dueDate: '2026-12-05',
      nowIso: '2026-11-30T12:00:00.000Z',
    });

    const updated = applyTaskUpdate(
      existing,
      { status: 'done', dueDate: null },
      '2026-11-30T13:00:00.000Z',
    );
    expect(updated.status).toBe('done');
    expect(updated.dueDate).toBeNull();
    expect(updated.title).toBe('Original');
    expect(updated.updatedAt).toBe('2026-11-30T13:00:00.000Z');

    expect(() => applyTaskUpdate(existing, {}, '2026-11-30T13:00:00.000Z')).toThrow(
      DomainValidationError,
    );
  });
});
