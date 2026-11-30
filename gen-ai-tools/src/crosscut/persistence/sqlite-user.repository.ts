import type { DatabaseSync } from 'node:sqlite';
import { ConflictError } from '../../domain/errors.js';
import type { User } from '../../domain/user.js';
import type { UserRepository } from '../ports/user-repository.port.js';

interface UserRow {
  id: string;
  name: string;
  email: string;
  password_hash: string;
  created_at: string;
}

function mapRow(row: UserRow): User {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    passwordHash: row.password_hash,
    createdAt: row.created_at,
  };
}

export class SqliteUserRepository implements UserRepository {
  constructor(private readonly db: DatabaseSync) {}

  findByEmail(email: string): User | null {
    const stmt = this.db.prepare(
      'SELECT id, name, email, password_hash, created_at FROM users WHERE email = ?',
    );
    const row = stmt.get(email) as UserRow | undefined;
    return row ? mapRow(row) : null;
  }

  findById(id: string): User | null {
    const stmt = this.db.prepare(
      'SELECT id, name, email, password_hash, created_at FROM users WHERE id = ?',
    );
    const row = stmt.get(id) as UserRow | undefined;
    return row ? mapRow(row) : null;
  }

  create(user: User): void {
    const stmt = this.db.prepare(
      'INSERT INTO users (id, name, email, password_hash, created_at) VALUES (?, ?, ?, ?, ?)',
    );
    try {
      stmt.run(user.id, user.name, user.email, user.passwordHash, user.createdAt);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : '';
      if (message.includes('UNIQUE constraint failed: users.email')) {
        throw new ConflictError('An account with this email already exists');
      }
      throw err;
    }
  }
}
