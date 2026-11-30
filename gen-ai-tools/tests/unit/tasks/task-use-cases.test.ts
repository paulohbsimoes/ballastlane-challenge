import { describe, expect, it } from 'vitest';
import { CreateTaskUseCase } from '../../../src/features/tasks/create-task/create-task.use-case.js';
import { ListTasksUseCase } from '../../../src/features/tasks/list-tasks/list-tasks.use-case.js';
import { GetTaskUseCase } from '../../../src/features/tasks/get-task/get-task.use-case.js';
import { UpdateTaskUseCase } from '../../../src/features/tasks/update-task/update-task.use-case.js';
import { DeleteTaskUseCase } from '../../../src/features/tasks/delete-task/delete-task.use-case.js';
import { DomainValidationError, NotFoundError } from '../../../src/domain/errors.js';
import type { Task } from '../../../src/domain/task.js';
import type { ListTasksQuery, TaskRepository } from '../../../src/crosscut/ports/task-repository.port.js';

function createFakes() {
  const tasks: Task[] = [];
  let seq = 0;

  const taskRepository: TaskRepository = {
    create: (task) => {
      tasks.push(task);
    },
    findByIdForUser: (taskId, userId) =>
      tasks.find((t) => t.id === taskId && t.userId === userId) ?? null,
    listForUser: (query: ListTasksQuery) => {
      const filtered = tasks.filter(
        (t) => t.userId === query.userId && (!query.status || t.status === query.status),
      );
      return {
        items: filtered.slice(query.offset, query.offset + query.limit),
        total: filtered.length,
      };
    },
    updateForUser: (updated) => {
      const idx = tasks.findIndex((t) => t.id === updated.id && t.userId === updated.userId);
      if (idx === -1) return false;
      tasks[idx] = updated;
      return true;
    },
    deleteForUser: (taskId, userId) => {
      const idx = tasks.findIndex((t) => t.id === taskId && t.userId === userId);
      if (idx === -1) return false;
      tasks.splice(idx, 1);
      return true;
    },
  };

  const idGenerator = { next: () => `task-${++seq}` };
  const clock = { nowIso: () => '2026-11-30T14:00:00.000Z' };

  return { taskRepository, idGenerator, clock };
}

describe('Task vertical slice use cases', () => {
  it('creates, gets, lists, updates, and deletes tasks scoped to user', () => {
    const fakes = createFakes();
    const createTask = new CreateTaskUseCase(fakes);
    const getTask = new GetTaskUseCase(fakes);
    const listTasks = new ListTasksUseCase(fakes);
    const updateTask = new UpdateTaskUseCase(fakes);
    const deleteTask = new DeleteTaskUseCase(fakes);

    const created = createTask.execute({
      userId: 'u-1',
      title: 'Write tests',
      dueDate: '2026-12-05',
    });
    expect(created.data.status).toBe('todo');
    expect(created.data.description).toBe('');
    expect(created.data.due_date).toBe('2026-12-05');

    // Owner can read; other user gets NotFoundError
    expect(getTask.execute({ userId: 'u-1', taskId: 'task-1' }).data.title).toBe('Write tests');
    expect(() => getTask.execute({ userId: 'u-2', taskId: 'task-1' })).toThrow(NotFoundError);

    // List returns pagination metadata
    const listed = listTasks.execute({
      userId: 'u-1',
      sort: 'created_at_desc',
      limit: 50,
      offset: 0,
    });
    expect(listed.meta).toEqual({ total: 1, limit: 50, offset: 0 });

    // Update clears due_date with null and rejects empty update
    const updated = updateTask.execute({
      userId: 'u-1',
      taskId: 'task-1',
      status: 'done',
      dueDate: null,
    });
    expect(updated.data.status).toBe('done');
    expect(updated.data.due_date).toBeNull();

    expect(() => updateTask.execute({ userId: 'u-1', taskId: 'task-1' })).toThrow(
      DomainValidationError,
    );
    expect(() =>
      updateTask.execute({ userId: 'u-2', taskId: 'task-1', title: 'Hijack' }),
    ).toThrow(NotFoundError);

    // Delete enforces ownership and idempotently fails with NotFoundError on second delete
    expect(() => deleteTask.execute({ userId: 'u-2', taskId: 'task-1' })).toThrow(NotFoundError);
    deleteTask.execute({ userId: 'u-1', taskId: 'task-1' });
    expect(() => deleteTask.execute({ userId: 'u-1', taskId: 'task-1' })).toThrow(NotFoundError);
  });
});
