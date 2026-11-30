import type { Task, TaskStatus } from '../../domain/task.js';

export const TASK_SORT_OPTIONS = ['created_at_desc', 'due_date_asc', 'due_date_desc'] as const;
export type TaskSortOption = (typeof TASK_SORT_OPTIONS)[number];

export interface ListTasksQuery {
  userId: string;
  status?: TaskStatus;
  search?: string;
  sort: TaskSortOption;
  limit: number;
  offset: number;
}

export interface ListTasksResult {
  items: Task[];
  total: number;
}

export interface TaskRepository {
  create(task: Task): void;
  findByIdForUser(taskId: string, userId: string): Task | null;
  listForUser(query: ListTasksQuery): ListTasksResult;
  updateForUser(task: Task): boolean;
  deleteForUser(taskId: string, userId: string): boolean;
}
