import type { DatabaseSync, SQLInputValue } from 'node:sqlite';
import type { Task, TaskStatus } from '../../domain/task.js';
import type {
  ListTasksQuery,
  ListTasksResult,
  TaskRepository,
  TaskSortOption,
} from '../ports/task-repository.port.js';

interface TaskRow {
  id: string;
  user_id: string;
  title: string;
  description: string;
  status: TaskStatus;
  due_date: string | null;
  created_at: string;
  updated_at: string;
}

function mapRow(row: TaskRow): Task {
  return {
    id: row.id,
    userId: row.user_id,
    title: row.title,
    description: row.description,
    status: row.status,
    dueDate: row.due_date,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function escapeLike(term: string): string {
  return term.replace(/[\\%_]/g, '\\$&');
}

function orderByClause(sort: TaskSortOption): string {
  switch (sort) {
    case 'due_date_asc':
      return 'ORDER BY (due_date IS NULL) ASC, due_date ASC, created_at DESC';
    case 'due_date_desc':
      return 'ORDER BY (due_date IS NULL) ASC, due_date DESC, created_at DESC';
    case 'created_at_desc':
    default:
      return 'ORDER BY created_at DESC, id DESC';
  }
}

export class SqliteTaskRepository implements TaskRepository {
  constructor(private readonly db: DatabaseSync) {}

  create(task: Task): void {
    const stmt = this.db.prepare(`
      INSERT INTO tasks (id, user_id, title, description, status, due_date, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    stmt.run(
      task.id,
      task.userId,
      task.title,
      task.description,
      task.status,
      task.dueDate,
      task.createdAt,
      task.updatedAt,
    );
  }

  findByIdForUser(taskId: string, userId: string): Task | null {
    const stmt = this.db.prepare(`
      SELECT id, user_id, title, description, status, due_date, created_at, updated_at
      FROM tasks
      WHERE id = ? AND user_id = ?
    `);
    const row = stmt.get(taskId, userId) as TaskRow | undefined;
    return row ? mapRow(row) : null;
  }

  listForUser(query: ListTasksQuery): ListTasksResult {
    const conditions: string[] = ['user_id = ?'];
    const params: SQLInputValue[] = [query.userId];

    if (query.status) {
      conditions.push('status = ?');
      params.push(query.status);
    }

    const trimmedSearch = query.search?.trim();
    if (trimmedSearch) {
      const pattern = `%${escapeLike(trimmedSearch)}%`;
      conditions.push("(LOWER(title) LIKE LOWER(?) ESCAPE '\\' OR LOWER(description) LIKE LOWER(?) ESCAPE '\\')");
      params.push(pattern, pattern);
    }

    const whereSql = conditions.join(' AND ');

    const countStmt = this.db.prepare(`SELECT COUNT(*) as total FROM tasks WHERE ${whereSql}`);
    const countRow = countStmt.get(...params) as { total: number } | undefined;
    const total = Number(countRow?.total ?? 0);

    const listStmt = this.db.prepare(`
      SELECT id, user_id, title, description, status, due_date, created_at, updated_at
      FROM tasks
      WHERE ${whereSql}
      ${orderByClause(query.sort)}
      LIMIT ? OFFSET ?
    `);
    const rows = listStmt.all(...params, query.limit, query.offset) as unknown as TaskRow[];

    return {
      items: rows.map(mapRow),
      total,
    };
  }

  updateForUser(task: Task): boolean {
    const stmt = this.db.prepare(`
      UPDATE tasks
      SET title = ?, description = ?, status = ?, due_date = ?, updated_at = ?
      WHERE id = ? AND user_id = ?
    `);
    const result = stmt.run(
      task.title,
      task.description,
      task.status,
      task.dueDate,
      task.updatedAt,
      task.id,
      task.userId,
    );
    return Number(result.changes) > 0;
  }

  deleteForUser(taskId: string, userId: string): boolean {
    const stmt = this.db.prepare('DELETE FROM tasks WHERE id = ? AND user_id = ?');
    const result = stmt.run(taskId, userId);
    return Number(result.changes) > 0;
  }
}
