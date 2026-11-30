import { DomainValidationError } from './errors.js';

export const TASK_STATUSES = ['todo', 'in_progress', 'done'] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export interface Task {
  id: string;
  userId: string;
  title: string;
  description: string;
  status: TaskStatus;
  dueDate: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TaskDto {
  id: string;
  user_id: string;
  title: string;
  description: string;
  status: TaskStatus;
  due_date: string | null;
  created_at: string;
  updated_at: string;
}

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isValidCalendarDate(value: string): boolean {
  const match = DATE_RE.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function assertValidTitle(rawTitle: string): string {
  const title = rawTitle.trim();
  if (title.length < 1 || title.length > 200) {
    throw new DomainValidationError('Request validation failed', [
      { field: 'title', message: 'Title must be between 1 and 200 characters' },
    ]);
  }
  return title;
}

function assertValidDescription(description: string): string {
  if (description.length > 2000) {
    throw new DomainValidationError('Request validation failed', [
      { field: 'description', message: 'Description must be at most 2000 characters' },
    ]);
  }
  return description;
}

function assertValidStatus(status: TaskStatus): TaskStatus {
  if (!TASK_STATUSES.includes(status)) {
    throw new DomainValidationError('Request validation failed', [
      { field: 'status', message: `Status must be one of: ${TASK_STATUSES.join(', ')}` },
    ]);
  }
  return status;
}

function assertValidDueDate(dueDate: string | null): string | null {
  if (dueDate === null) return null;
  if (!isValidCalendarDate(dueDate)) {
    throw new DomainValidationError('Request validation failed', [
      { field: 'due_date', message: 'Must be a valid YYYY-MM-DD calendar date' },
    ]);
  }
  return dueDate;
}

export interface CreateTaskEntityInput {
  id: string;
  userId: string;
  title: string;
  description?: string;
  status?: TaskStatus;
  dueDate?: string | null;
  nowIso: string;
}

export function createTaskEntity(input: CreateTaskEntityInput): Task {
  return {
    id: input.id,
    userId: input.userId,
    title: assertValidTitle(input.title),
    description: assertValidDescription(input.description ?? ''),
    status: assertValidStatus(input.status ?? 'todo'),
    dueDate: assertValidDueDate(input.dueDate ?? null),
    createdAt: input.nowIso,
    updatedAt: input.nowIso,
  };
}

export interface TaskUpdatePatch {
  title?: string;
  description?: string;
  status?: TaskStatus;
  dueDate?: string | null;
}

export function applyTaskUpdate(
  existing: Task,
  patch: TaskUpdatePatch,
  updatedAt: string,
): Task {
  const hasAnyField =
    patch.title !== undefined ||
    patch.description !== undefined ||
    patch.status !== undefined ||
    patch.dueDate !== undefined;

  if (!hasAnyField) {
    throw new DomainValidationError('Request validation failed', [
      { field: 'body', message: 'At least one field must be provided to update' },
    ]);
  }

  return {
    ...existing,
    title: patch.title !== undefined ? assertValidTitle(patch.title) : existing.title,
    description:
      patch.description !== undefined
        ? assertValidDescription(patch.description)
        : existing.description,
    status: patch.status !== undefined ? assertValidStatus(patch.status) : existing.status,
    dueDate: patch.dueDate !== undefined ? assertValidDueDate(patch.dueDate) : existing.dueDate,
    updatedAt,
  };
}

export function toTaskDto(task: Task): TaskDto {
  return {
    id: task.id,
    user_id: task.userId,
    title: task.title,
    description: task.description,
    status: task.status,
    due_date: task.dueDate,
    created_at: task.createdAt,
    updated_at: task.updatedAt,
  };
}
