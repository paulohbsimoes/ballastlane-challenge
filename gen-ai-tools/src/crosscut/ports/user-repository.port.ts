import type { User } from '../../domain/user.js';

export interface UserRepository {
  findByEmail(email: string): User | null;
  findById(id: string): User | null;
  create(user: User): void;
}
