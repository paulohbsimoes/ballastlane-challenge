# Task Management System Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a Clean Architecture + Vertical Slices Task Management REST API in Node.js/TypeScript (Express 5, Zod, built-in `node:sqlite`) with JWT authentication, per-user task ownership, a zero-build Alpine.js static frontend, and comprehensive unit + HTTP integration tests.

**Architecture:** Source dependencies point strictly inward (`composition-root` → outer adapters & vertical-slice endpoints → vertical-slice use cases → `domain` & narrow port interfaces). Each use case lives in its own folder under `src/features/<area>/<use-case>/`, while shared ports, SQLite persistence, security, HTTP middleware, and config live in `src/crosscut/`. Express serves the static Alpine.js UI from `public/` and local `/vendor/alpine.min.js`.

**Tech Stack:** Node.js `>=22.5.0` (verified on `v26.4.0`), TypeScript (`strict: true`, ESM `NodeNext`), Express 5, Zod, `node:sqlite` (`DatabaseSync`), `jsonwebtoken`, `helmet`, `alpinejs`, Vitest, Supertest, `tsx`.

## Global Constraints

- Working directory for all project files and commands: `C:\Users\Paulo\Desktop\ballastlane-challenge\gen-ai-tools`
- Node version floor: `>=22.5.0` using built-in `node:sqlite` (`DatabaseSync`) — zero native SQLite C++ addons (`better-sqlite3` must NOT be installed).
- Module system: ESM (`"type": "module"`, `"module": "NodeNext"`, `"moduleResolution": "NodeNext"`). All relative imports in `.ts` files use `.js` extensions.
- Express 5 rule: `req.query` is a getter-only property in Express 5 — never assign to `req.query`; parse via `parseBody` / `parseQuery` / `parseParams` helpers that return typed values and let `ZodError` propagate to the centralized error handler.
- Dependency Rule: `src/domain/*` has zero third-party imports; `*.use-case.ts` imports only `src/domain/*` and `src/crosscut/ports/*` (no Express, Zod, SQLite, or JWT imports).
- All API errors return `{ error: { code, message, details? } }`.
- Per-user ownership: accessing/mutating another user's task always returns `404 NOT_FOUND` (anti-IDOR).
- Login failures (unknown email or wrong password) always return `401 UNAUTHORIZED` with `"Invalid email or password"`.
- Windows PowerShell note: use `;` (not `&&`) if chaining commands in PowerShell 5.1, or run commands sequentially.

---

## File Map

| Path | Responsibility |
|---|---|
| `package.json`, `tsconfig.json`, `vitest.config.ts`, `.gitignore` | Project manifest, strict ESM TS config, Vitest setup, git ignores |
| `src/domain/errors.ts` | Pure domain error classes (`DomainError`, `DomainValidationError`, `UnauthorizedError`, `NotFoundError`, `ConflictError`) |
| `src/domain/user.ts` | `User`, `PublicUser`, `normalizeEmail()`, `toPublicUser()` |
| `src/domain/task.ts` | `Task`, `TaskStatus`, `TaskDto`, `isValidCalendarDate()`, `createTaskEntity()`, `applyTaskUpdate()`, `toTaskDto()` |
| `src/crosscut/ports/*.port.ts` | Narrow interfaces: `UserRepository`, `TaskRepository`, `PasswordHasher`, `TokenService`, `Clock`, `IdGenerator` |
| `src/crosscut/config.ts` | Validated env config (`PORT`, `DB_PATH`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `SEED_DEMO_DATA`, `NODE_ENV`) |
| `src/crosscut/security/*` | `ScryptPasswordHasher`, `JwtTokenService` |
| `src/crosscut/system/*` | `SystemClock`, `UuidGenerator` |
| `src/crosscut/persistence/*` | `openDatabase()`, `SqliteUserRepository`, `SqliteTaskRepository`, `seedDemoData()` |
| `src/crosscut/http/*` | `createHttpApp()`, `createAuthMiddleware()`, `parseBody`/`parseQuery`/`parseParams`, `errorHandler()` |
| `src/features/auth/register-user/*` | Register use case, Zod schema, Express endpoint |
| `src/features/auth/login-user/*` | Login use case, Zod schema, Express endpoint |
| `src/features/auth/get-current-user/*` | Current user use case, Express endpoint |
| `src/features/tasks/create-task/*` | Create task use case, Zod schema, Express endpoint |
| `src/features/tasks/list-tasks/*` | List tasks use case, Zod schema, Express endpoint |
| `src/features/tasks/get-task/*` | Get task use case, Zod schema, Express endpoint |
| `src/features/tasks/update-task/*` | Update task (`PUT`/`PATCH`) use case, Zod schemas, Express endpoint |
| `src/features/tasks/delete-task/*` | Delete task use case, Zod schema, Express endpoint |
| `src/composition-root.ts` | Wires concrete adapters → use cases → Express routes (`createApp`) |
| `src/index.ts` | Process entrypoint: config, DB open/seed, HTTP listen, graceful shutdown |
| `public/index.html`, `api.js`, `app.js`, `styles.css` | Zero-build Alpine.js frontend UI |
| `tests/unit/**`, `tests/integration/**` | Unit tests (fakes) & full HTTP integration tests (`:memory:` SQLite) |
| `README.md` | Setup, scripts, env vars, demo credentials, API usage |

---

### Task 1: Project Scaffolding, Domain Entities & Domain Invariants

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `vitest.config.ts`
- Create: `.gitignore`
- Create: `src/domain/errors.ts`
- Create: `src/domain/user.ts`
- Create: `src/domain/task.ts`
- Test: `tests/unit/domain/domain.test.ts`

**Interfaces:**
- Consumes: none (innermost layer).
- Produces:
  - `src/domain/errors.ts`: `ErrorDetail`, `DomainError`, `DomainValidationError`, `UnauthorizedError`, `NotFoundError`, `ConflictError`
  - `src/domain/user.ts`: `User`, `PublicUser`, `normalizeEmail(email: string): string`, `toPublicUser(user: User): PublicUser`
  - `src/domain/task.ts`: `TASK_STATUSES`, `TaskStatus`, `Task`, `TaskDto`, `isValidCalendarDate(value: string): boolean`, `createTaskEntity(input): Task`, `applyTaskUpdate(existing: Task, patch, updatedAt: string): Task`, `toTaskDto(task: Task): TaskDto`

- [ ] **Step 1: Create project config files (`package.json`, `tsconfig.json`, `vitest.config.ts`, `.gitignore`) and install dependencies**

Create `package.json`:
```json
{
  "name": "task-manager-api",
  "version": "1.0.0",
  "private": true,
  "type": "module",
  "engines": {
    "node": ">=22.5.0"
  },
  "scripts": {
    "dev": "tsx watch src/index.ts",
    "build": "tsc -p tsconfig.json",
    "start": "node dist/index.js",
    "typecheck": "tsc --noEmit",
    "test": "vitest run"
  },
  "dependencies": {
    "alpinejs": "^3.14.9",
    "express": "^5.1.0",
    "helmet": "^8.1.0",
    "jsonwebtoken": "^9.0.2",
    "zod": "^3.24.2"
  },
  "devDependencies": {
    "@types/express": "^5.0.1",
    "@types/jsonwebtoken": "^9.0.9",
    "@types/node": "^22.14.0",
    "@types/supertest": "^6.0.3",
    "supertest": "^7.1.0",
    "tsx": "^4.19.3",
    "typescript": "^5.8.3",
    "vitest": "^3.1.1"
  }
}
```

Create `tsconfig.json`:
```json
{
  "compilerOptions": {
    "target": "ES2023",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "lib": ["ES2023"],
    "outDir": "dist",
    "rootDir": "src",
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "esModuleInterop": true,
    "forceConsistentCasingInFileNames": true,
    "skipLibCheck": true,
    "resolveJsonModule": true,
    "sourceMap": true
  },
  "include": ["src/**/*.ts"],
  "exclude": ["node_modules", "dist", "tests"]
}
```

Create `vitest.config.ts`:
```ts
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
```

Create `.gitignore`:
```text
node_modules/
dist/
data/
*.sqlite
*.sqlite-shm
*.sqlite-wal
.env
```

Run: `npm install`
Expected: packages install cleanly with exit code 0 and `node_modules/` created.

- [ ] **Step 2: Write the failing unit tests for domain rules**

Create `tests/unit/domain/domain.test.ts`:
```ts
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
```

- [ ] **Step 3: Run test to verify it fails**

Run: `npx vitest run tests/unit/domain/domain.test.ts`
Expected: FAIL — cannot resolve `../../../src/domain/errors.js` (and `user.js`, `task.js`).

- [ ] **Step 4: Implement `src/domain/errors.ts`, `src/domain/user.ts`, and `src/domain/task.ts`**

Create `src/domain/errors.ts`:
```ts
export interface ErrorDetail {
  field: string;
  message: string;
}

export class DomainError extends Error {
  public readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = new.target.name;
    this.code = code;
  }
}

export class DomainValidationError extends DomainError {
  public readonly details?: ErrorDetail[];

  constructor(message = 'Request validation failed', details?: ErrorDetail[]) {
    super('VALIDATION_ERROR', message);
    this.details = details;
  }
}

export class UnauthorizedError extends DomainError {
  constructor(message = 'Authentication required') {
    super('UNAUTHORIZED', message);
  }
}

export class NotFoundError extends DomainError {
  constructor(message = 'Resource not found') {
    super('NOT_FOUND', message);
  }
}

export class ConflictError extends DomainError {
  constructor(message = 'Resource conflict') {
    super('CONFLICT', message);
  }
}
```

Create `src/domain/user.ts`:
```ts
export interface User {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  createdAt: string;
}

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  created_at: string;
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function toPublicUser(user: User): PublicUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    created_at: user.createdAt,
  };
}
```

Create `src/domain/task.ts`:
```ts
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
```

- [ ] **Step 5: Run tests and typecheck**

Run: `npx vitest run tests/unit/domain/domain.test.ts`
Expected: PASS (all 6 tests pass).

Run: `npm run typecheck`
Expected: PASS with zero errors.

- [ ] **Step 6: Commit**

Run:
```powershell
git add package.json package-lock.json tsconfig.json vitest.config.ts .gitignore src/domain/ tests/unit/domain/domain.test.ts
git commit -m "feat(domain): scaffold project and add user/task domain entities and invariants"
```

---

### Task 2: Cross-Cutting Ports, Config, Security & System Adapters

**Files:**
- Create: `src/crosscut/ports/user-repository.port.ts`
- Create: `src/crosscut/ports/task-repository.port.ts`
- Create: `src/crosscut/ports/security.port.ts`
- Create: `src/crosscut/ports/system.port.ts`
- Create: `src/crosscut/config.ts`
- Create: `src/crosscut/security/scrypt-password-hasher.ts`
- Create: `src/crosscut/security/jwt-token-service.ts`
- Create: `src/crosscut/system/system-clock.ts`
- Create: `src/crosscut/system/uuid-generator.ts`
- Test: `tests/unit/crosscut/security-and-config.test.ts`

**Interfaces:**
- Consumes: `User` (`src/domain/user.ts`), `Task`, `TaskStatus` (`src/domain/task.ts`).
- Produces:
  - `UserRepository`: `findByEmail(email)`, `findById(id)`, `create(user)`
  - `TaskSortOption`, `ListTasksQuery`, `TaskRepository`: `create(task)`, `findByIdForUser(taskId, userId)`, `listForUser(query)`, `updateForUser(task)`, `deleteForUser(taskId, userId)`
  - `PasswordHasher`: `hash(plainText)`, `verify(plainText, storedHash)`
  - `TokenPayload`, `TokenService`: `sign(payload)`, `verify(token)`
  - `Clock`: `nowIso()`, `IdGenerator`: `next()`
  - `AppConfig`, `loadConfig(env?)`
  - `ScryptPasswordHasher`, `JwtTokenService`, `SystemClock`, `UuidGenerator`

- [ ] **Step 1: Create the port interfaces (`src/crosscut/ports/*.port.ts`)**

Create `src/crosscut/ports/user-repository.port.ts`:
```ts
import type { User } from '../../domain/user.js';

export interface UserRepository {
  findByEmail(email: string): User | null;
  findById(id: string): User | null;
  create(user: User): void;
}
```

Create `src/crosscut/ports/task-repository.port.ts`:
```ts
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
```

Create `src/crosscut/ports/security.port.ts`:
```ts
export interface PasswordHasher {
  hash(plainText: string): Promise<string>;
  verify(plainText: string, storedHash: string): Promise<boolean>;
}

export interface TokenPayload {
  userId: string;
  email: string;
}

export interface TokenService {
  sign(payload: TokenPayload): string;
  verify(token: string): TokenPayload | null;
}
```

Create `src/crosscut/ports/system.port.ts`:
```ts
export interface Clock {
  nowIso(): string;
}

export interface IdGenerator {
  next(): string;
}
```

- [ ] **Step 2: Write the failing unit tests for config, password hasher, and JWT service**

Create `tests/unit/crosscut/security-and-config.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { DEV_JWT_SECRET, loadConfig } from '../../../src/crosscut/config.js';
import { ScryptPasswordHasher } from '../../../src/crosscut/security/scrypt-password-hasher.js';
import { JwtTokenService } from '../../../src/crosscut/security/jwt-token-service.js';
import { SystemClock } from '../../../src/crosscut/system/system-clock.js';
import { UuidGenerator } from '../../../src/crosscut/system/uuid-generator.js';

describe('loadConfig', () => {
  it('returns safe development defaults and disables seeding in test env', () => {
    const dev = loadConfig({ NODE_ENV: 'development' });
    expect(dev.port).toBe(3000);
    expect(dev.dbPath).toBe('./data/tasks.sqlite');
    expect(dev.jwtSecret).toBe(DEV_JWT_SECRET);
    expect(dev.seedDemoData).toBe(true);

    const test = loadConfig({ NODE_ENV: 'test' });
    expect(test.seedDemoData).toBe(false);
  });

  it('throws in production when JWT_SECRET is missing, short, or equal to dev default', () => {
    expect(() => loadConfig({ NODE_ENV: 'production' })).toThrow(/JWT_SECRET/);
    expect(() => loadConfig({ NODE_ENV: 'production', JWT_SECRET: 'short' })).toThrow(/JWT_SECRET/);
    expect(() =>
      loadConfig({ NODE_ENV: 'production', JWT_SECRET: DEV_JWT_SECRET }),
    ).toThrow(/JWT_SECRET/);

    const prod = loadConfig({
      NODE_ENV: 'production',
      JWT_SECRET: 'super-secure-production-secret-key',
      PORT: '8080',
    });
    expect(prod.port).toBe(8080);
    expect(prod.jwtSecret).toBe('super-secure-production-secret-key');
  });
});

describe('ScryptPasswordHasher', () => {
  it('hashes with unique salt and verifies matching vs non-matching passwords', async () => {
    const hasher = new ScryptPasswordHasher();
    const hash1 = await hasher.hash('password123');
    const hash2 = await hasher.hash('password123');

    expect(hash1).not.toBe(hash2);
    expect(await hasher.verify('password123', hash1)).toBe(true);
    expect(await hasher.verify('wrong-password', hash1)).toBe(false);
    expect(await hasher.verify('password123', 'malformed-hash')).toBe(false);
  });
});

describe('JwtTokenService', () => {
  it('signs and verifies payloads and returns null on wrong secret or expired token', () => {
    const service = new JwtTokenService('test-secret-key-1234', '1h');
    const token = service.sign({ userId: 'u-1', email: 'alice@example.com' });

    expect(service.verify(token)).toEqual({ userId: 'u-1', email: 'alice@example.com' });

    const otherSecret = new JwtTokenService('different-secret-key', '1h');
    expect(otherSecret.verify(token)).toBeNull();

    const expiredService = new JwtTokenService('test-secret-key-1234', '-1s');
    const expiredToken = expiredService.sign({ userId: 'u-1', email: 'alice@example.com' });
    expect(service.verify(expiredToken)).toBeNull();
  });
});

describe('System adapters', () => {
  it('generates valid ISO timestamps and UUIDs', () => {
    const iso = new SystemClock().nowIso();
    expect(Number.isNaN(Date.parse(iso))).toBe(false);

    const uuid = new UuidGenerator().next();
    expect(uuid).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );
  });
});
```

- [ ] **Step 3: Run test to verify it fails**

Run: `npx vitest run tests/unit/crosscut/security-and-config.test.ts`
Expected: FAIL — missing implementation files.

- [ ] **Step 4: Implement config, security adapters, and system adapters**

Create `src/crosscut/config.ts`:
```ts
export const DEV_JWT_SECRET = 'dev-only-change-me-in-production';

export type NodeEnv = 'development' | 'test' | 'production';

export interface AppConfig {
  nodeEnv: NodeEnv;
  port: number;
  dbPath: string;
  jwtSecret: string;
  jwtExpiresIn: string;
  seedDemoData: boolean;
  isDefaultJwtSecret: boolean;
}

function parseNodeEnv(raw?: string): NodeEnv {
  if (raw === 'production' || raw === 'test' || raw === 'development') {
    return raw;
  }
  return 'development';
}

function parsePort(raw?: string): number {
  if (!raw) return 3000;
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 65535) {
    throw new Error(`Invalid PORT value: ${raw}`);
  }
  return parsed;
}

function parseBool(raw: string | undefined, defaultValue: boolean): boolean {
  if (raw === undefined) return defaultValue;
  return raw.toLowerCase() === 'true' || raw === '1';
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const nodeEnv = parseNodeEnv(env.NODE_ENV);
  const jwtSecret = env.JWT_SECRET?.trim() || DEV_JWT_SECRET;
  const isDefaultJwtSecret = jwtSecret === DEV_JWT_SECRET;

  if (nodeEnv === 'production' && (isDefaultJwtSecret || jwtSecret.length < 16)) {
    throw new Error(
      'JWT_SECRET must be set to a non-default string of at least 16 characters in production',
    );
  }

  return {
    nodeEnv,
    port: parsePort(env.PORT),
    dbPath: env.DB_PATH?.trim() || './data/tasks.sqlite',
    jwtSecret,
    jwtExpiresIn: env.JWT_EXPIRES_IN?.trim() || '24h',
    seedDemoData: parseBool(env.SEED_DEMO_DATA, nodeEnv !== 'test'),
    isDefaultJwtSecret,
  };
}
```

Create `src/crosscut/security/scrypt-password-hasher.ts`:
```ts
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import type { PasswordHasher } from '../ports/security.port.js';

const KEY_LENGTH = 64;

function scryptAsync(password: string, salt: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, KEY_LENGTH, (err, derivedKey) => {
      if (err) reject(err);
      else resolve(derivedKey);
    });
  });
}

export class ScryptPasswordHasher implements PasswordHasher {
  async hash(plainText: string): Promise<string> {
    const salt = randomBytes(16).toString('hex');
    const derived = await scryptAsync(plainText, salt);
    return `${salt}:${derived.toString('hex')}`;
  }

  async verify(plainText: string, storedHash: string): Promise<boolean> {
    const parts = storedHash.split(':');
    if (parts.length !== 2) return false;
    const [salt, keyHex] = parts;
    if (!salt || !keyHex) return false;

    const expected = Buffer.from(keyHex, 'hex');
    if (expected.length !== KEY_LENGTH) return false;

    const derived = await scryptAsync(plainText, salt);
    return timingSafeEqual(derived, expected);
  }
}
```

Create `src/crosscut/security/jwt-token-service.ts`:
```ts
import jwt, { type SignOptions } from 'jsonwebtoken';
import type { TokenPayload, TokenService } from '../ports/security.port.js';

interface RawJwtClaims {
  sub?: unknown;
  email?: unknown;
}

export class JwtTokenService implements TokenService {
  constructor(
    private readonly secret: string,
    private readonly expiresIn: string = '24h',
  ) {}

  sign(payload: TokenPayload): string {
    const options: SignOptions = {
      algorithm: 'HS256',
      expiresIn: this.expiresIn as SignOptions['expiresIn'],
      subject: payload.userId,
    };
    return jwt.sign({ email: payload.email }, this.secret, options);
  }

  verify(token: string): TokenPayload | null {
    try {
      const decoded = jwt.verify(token, this.secret, {
        algorithms: ['HS256'],
      }) as RawJwtClaims;
      if (typeof decoded.sub !== 'string' || typeof decoded.email !== 'string') {
        return null;
      }
      return { userId: decoded.sub, email: decoded.email };
    } catch {
      return null;
    }
  }
}
```

Create `src/crosscut/system/system-clock.ts`:
```ts
import type { Clock } from '../ports/system.port.js';

export class SystemClock implements Clock {
  nowIso(): string {
    return new Date().toISOString();
  }
}
```

Create `src/crosscut/system/uuid-generator.ts`:
```ts
import { randomUUID } from 'node:crypto';
import type { IdGenerator } from '../ports/system.port.js';

export class UuidGenerator implements IdGenerator {
  next(): string {
    return randomUUID();
  }
}
```

- [ ] **Step 5: Run tests and typecheck**

Run: `npx vitest run tests/unit/crosscut/security-and-config.test.ts`
Expected: PASS (all 5 tests pass).

Run: `npm run typecheck`
Expected: PASS.

- [ ] **Step 6: Commit**

Run:
```powershell
git add src/crosscut/ports/ src/crosscut/config.ts src/crosscut/security/ src/crosscut/system/ tests/unit/crosscut/security-and-config.test.ts
git commit -m "feat(crosscut): add port interfaces, config validation, security and system adapters"
```

---

### Task 3: Cross-Cutting Persistence (SQLite Database, Repositories & Seeder)

**Files:**
- Create: `src/crosscut/persistence/database.ts`
- Create: `src/crosscut/persistence/sqlite-user.repository.ts`
- Create: `src/crosscut/persistence/sqlite-task.repository.ts`
- Create: `src/crosscut/persistence/seed.ts`
- Test: `tests/unit/crosscut/sqlite-repositories.test.ts`

**Interfaces:**
- Consumes: `User`, `Task`, `TaskStatus`, `ConflictError`, `UserRepository`, `TaskRepository`, `ListTasksQuery`, `PasswordHasher`, `IdGenerator`, `Clock`.
- Produces:
  - `openDatabase(dbPath: string): DatabaseSync`
  - `SqliteUserRepository implements UserRepository`
  - `SqliteTaskRepository implements TaskRepository`
  - `seedDemoData(deps): Promise<void>`

- [ ] **Step 1: Write the failing tests for SQLite repositories and idempotent seeding**

Create `tests/unit/crosscut/sqlite-repositories.test.ts`:
```ts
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/unit/crosscut/sqlite-repositories.test.ts`
Expected: FAIL — missing persistence modules.

- [ ] **Step 3: Implement `database.ts`, `sqlite-user.repository.ts`, `sqlite-task.repository.ts`, and `seed.ts`**

Create `src/crosscut/persistence/database.ts`:
```ts
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS tasks (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'todo' CHECK (status IN ('todo', 'in_progress', 'done')),
  due_date TEXT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_tasks_user_status ON tasks(user_id, status);
CREATE INDEX IF NOT EXISTS idx_tasks_user_due_date ON tasks(user_id, due_date);
`;

export function openDatabase(dbPath: string): DatabaseSync {
  if (dbPath !== ':memory:') {
    mkdirSync(path.dirname(path.resolve(dbPath)), { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON;');
  if (dbPath !== ':memory:') {
    db.exec('PRAGMA journal_mode = WAL;');
  }
  db.exec(SCHEMA_SQL);
  return db;
}
```

Create `src/crosscut/persistence/sqlite-user.repository.ts`:
```ts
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
```

Create `src/crosscut/persistence/sqlite-task.repository.ts`:
```ts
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
```

Create `src/crosscut/persistence/seed.ts`:
```ts
import { createTaskEntity, type TaskStatus } from '../../domain/task.js';
import type { PasswordHasher } from '../ports/security.port.js';
import type { Clock, IdGenerator } from '../ports/system.port.js';
import type { TaskRepository } from '../ports/task-repository.port.js';
import type { UserRepository } from '../ports/user-repository.port.js';

export interface SeedDeps {
  userRepository: UserRepository;
  taskRepository: TaskRepository;
  passwordHasher: PasswordHasher;
  idGenerator: IdGenerator;
  clock: Clock;
}

function addDaysYyyyMmDd(offsetDays: number): string {
  const date = new Date();
  date.setDate(date.getDate() + offsetDays);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

interface DemoSeedAccount {
  name: string;
  email: string;
  password: string;
  tasks: Array<{
    title: string;
    description: string;
    status: TaskStatus;
    dueDate: string | null;
  }>;
}

export async function seedDemoData(deps: SeedDeps): Promise<void> {
  const accounts: DemoSeedAccount[] = [
    {
      name: 'Alice Demo',
      email: 'alice@example.com',
      password: 'password123',
      tasks: [
        {
          title: 'Review API architecture spec',
          description: 'Verify Clean Architecture boundaries and vertical slices.',
          status: 'done',
          dueDate: addDaysYyyyMmDd(-1),
        },
        {
          title: 'Finish Q4 sprint planning',
          description: 'Prioritize overdue bugs before adding new features.',
          status: 'in_progress',
          dueDate: addDaysYyyyMmDd(-2),
        },
        {
          title: 'Prepare release notes',
          description: 'Summarize endpoints, validation rules, and UI shortcuts.',
          status: 'todo',
          dueDate: addDaysYyyyMmDd(4),
        },
      ],
    },
    {
      name: 'Bob Demo',
      email: 'bob@example.com',
      password: 'password123',
      tasks: [
        {
          title: 'Audit database indexes',
          description: 'Confirm user_id + status and due_date indexes are in place.',
          status: 'todo',
          dueDate: addDaysYyyyMmDd(3),
        },
        {
          title: 'Document onboarding steps',
          description: 'Ensure a fresh clone starts with one command.',
          status: 'in_progress',
          dueDate: null,
        },
      ],
    },
  ];

  for (const account of accounts) {
    if (deps.userRepository.findByEmail(account.email)) {
      continue;
    }

    const nowIso = deps.clock.nowIso();
    const userId = deps.idGenerator.next();
    const passwordHash = await deps.passwordHasher.hash(account.password);

    deps.userRepository.create({
      id: userId,
      name: account.name,
      email: account.email,
      passwordHash,
      createdAt: nowIso,
    });

    for (const sample of account.tasks) {
      const task = createTaskEntity({
        id: deps.idGenerator.next(),
        userId,
        title: sample.title,
        description: sample.description,
        status: sample.status,
        dueDate: sample.dueDate,
        nowIso: deps.clock.nowIso(),
      });
      deps.taskRepository.create(task);
    }
  }
}
```

- [ ] **Step 4: Run tests and typecheck**

Run: `npx vitest run tests/unit/crosscut/sqlite-repositories.test.ts`
Expected: PASS (all 3 tests pass).

Run: `npm run typecheck`
Expected: PASS.

- [ ] **Step 5: Commit**

Run:
```powershell
git add src/crosscut/persistence/ tests/unit/crosscut/sqlite-repositories.test.ts
git commit -m "feat(persistence): add SQLite database bootstrap, repositories, and idempotent seeder"
```

---

### Task 4: Cross-Cutting HTTP Infrastructure (Express 5, Auth Middleware, Validation & Error Handler)

**Files:**
- Create: `src/crosscut/http/validate.middleware.ts`
- Create: `src/crosscut/http/auth.middleware.ts`
- Create: `src/crosscut/http/error-handler.ts`
- Create: `src/crosscut/http/create-http-app.ts`
- Test: `tests/unit/crosscut/http-middleware.test.ts`

**Interfaces:**
- Consumes: `DomainError`, `DomainValidationError`, `UnauthorizedError`, `NotFoundError`, `ConflictError`, `TokenService`, `UserRepository`.
- Produces:
  - `parseBody<T>(schema, raw): T`, `parseQuery<T>(schema, raw): T`, `parseParams<T>(schema, raw): T`
  - `AuthenticatedRequest` (`Request & { user?: { userId: string; email: string } }`), `createAuthMiddleware(tokenService, userRepository): RequestHandler`
  - `apiNotFoundHandler: RequestHandler`, `errorHandler: ErrorRequestHandler`
  - `createHttpApp(): Express` (configures `helmet`, `express.json({ limit: '16kb' })`, `/vendor/alpine.min.js`, static `public/`, and `GET /api/health`)

- [ ] **Step 1: Write failing tests for HTTP middleware and error handler**

Create `tests/unit/crosscut/http-middleware.test.ts`:
```ts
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/unit/crosscut/http-middleware.test.ts`
Expected: FAIL — missing HTTP crosscut files.

- [ ] **Step 3: Implement `validate.middleware.ts`, `auth.middleware.ts`, `error-handler.ts`, and `create-http-app.ts`**

Create `src/crosscut/http/validate.middleware.ts`:
```ts
import type { ZodType } from 'zod';

export function parseBody<T>(schema: ZodType<T>, raw: unknown): T {
  return schema.parse(raw);
}

export function parseQuery<T>(schema: ZodType<T>, raw: unknown): T {
  return schema.parse(raw);
}

export function parseParams<T>(schema: ZodType<T>, raw: unknown): T {
  return schema.parse(raw);
}
```

Create `src/crosscut/http/auth.middleware.ts`:
```ts
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { UnauthorizedError } from '../../domain/errors.js';
import type { TokenPayload, TokenService } from '../ports/security.port.js';
import type { UserRepository } from '../ports/user-repository.port.js';

export interface AuthenticatedRequest extends Request {
  user?: TokenPayload;
}

export function createAuthMiddleware(
  tokenService: TokenService,
  userRepository: UserRepository,
): RequestHandler {
  return (req: AuthenticatedRequest, _res: Response, next: NextFunction): void => {
    const header = req.header('authorization');
    if (!header || !header.startsWith('Bearer ')) {
      next(new UnauthorizedError('Missing or invalid Authorization header'));
      return;
    }

    const token = header.slice('Bearer '.length).trim();
    if (!token) {
      next(new UnauthorizedError('Missing or invalid Authorization header'));
      return;
    }

    const payload = tokenService.verify(token);
    if (!payload) {
      next(new UnauthorizedError('Invalid or expired token'));
      return;
    }

    const existingUser = userRepository.findById(payload.userId);
    if (!existingUser) {
      next(new UnauthorizedError('Invalid or expired token'));
      return;
    }

    req.user = { userId: existingUser.id, email: existingUser.email };
    next();
  };
}

export function requireAuthUser(req: AuthenticatedRequest): TokenPayload {
  if (!req.user) {
    throw new UnauthorizedError('Authentication required');
  }
  return req.user;
}
```

Create `src/crosscut/http/error-handler.ts`:
```ts
import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError } from 'zod';
import {
  ConflictError,
  DomainError,
  DomainValidationError,
  NotFoundError,
  UnauthorizedError,
} from '../../domain/errors.js';

export const apiNotFoundHandler: RequestHandler = (req, _res, next) => {
  next(new NotFoundError(`Route not found: ${req.method} ${req.originalUrl}`));
};

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof ZodError) {
    res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Request validation failed',
        details: err.issues.map((issue) => ({
          field: issue.path.length > 0 ? issue.path.join('.') : 'body',
          message: issue.message,
        })),
      },
    });
    return;
  }

  if (err instanceof SyntaxError && 'status' in err && (err as { status?: number }).status === 400) {
    res.status(400).json({
      error: {
        code: 'INVALID_JSON',
        message: 'Malformed JSON request body',
      },
    });
    return;
  }

  if (err instanceof DomainValidationError) {
    res.status(400).json({
      error: {
        code: err.code,
        message: err.message,
        ...(err.details ? { details: err.details } : {}),
      },
    });
    return;
  }

  if (err instanceof UnauthorizedError) {
    res.status(401).json({
      error: {
        code: err.code,
        message: err.message,
      },
    });
    return;
  }

  if (err instanceof NotFoundError) {
    res.status(404).json({
      error: {
        code: err.code,
        message: err.message,
      },
    });
    return;
  }

  if (err instanceof ConflictError) {
    res.status(409).json({
      error: {
        code: err.code,
        message: err.message,
      },
    });
    return;
  }

  if (err instanceof DomainError) {
    res.status(400).json({
      error: {
        code: err.code,
        message: err.message,
      },
    });
    return;
  }

  if (process.env.NODE_ENV !== 'test') {
    console.error('[UnhandledError]', err);
  }

  res.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message: 'An unexpected error occurred',
    },
  });
};
```

Create `src/crosscut/http/create-http-app.ts`:
```ts
import express, { type Express } from 'express';
import helmet from 'helmet';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const require = createRequire(import.meta.url);

export const PUBLIC_DIR = path.resolve(__dirname, '../../../public');
const ALPINE_BUNDLE_PATH = require.resolve('alpinejs/dist/cdn.min.js');

export function createHttpApp(): Express {
  const app = express();

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'", "'unsafe-eval'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:'],
        },
      },
    }),
  );

  app.use(express.json({ limit: '16kb' }));

  app.get('/vendor/alpine.min.js', (_req, res) => {
    res.sendFile(ALPINE_BUNDLE_PATH);
  });

  app.use(express.static(PUBLIC_DIR));

  app.get('/api/health', (_req, res) => {
    res.status(200).json({ status: 'ok' });
  });

  return app;
}
```

- [ ] **Step 4: Run tests and typecheck**

Run: `npx vitest run tests/unit/crosscut/http-middleware.test.ts`
Expected: PASS.

Run: `npm run typecheck`
Expected: PASS.

- [ ] **Step 5: Commit**

Run:
```powershell
git add src/crosscut/http/ tests/unit/crosscut/http-middleware.test.ts
git commit -m "feat(http): add Express 5 app setup, auth middleware, validation helpers, and error handler"
```

---

### Task 5: Auth Vertical Slices (`register-user`, `login-user`, `get-current-user`)

**Files:**
- Create: `src/features/auth/register-user/register-user.use-case.ts`
- Create: `src/features/auth/register-user/register-user.schema.ts`
- Create: `src/features/auth/register-user/register-user.endpoint.ts`
- Create: `src/features/auth/login-user/login-user.use-case.ts`
- Create: `src/features/auth/login-user/login-user.schema.ts`
- Create: `src/features/auth/login-user/login-user.endpoint.ts`
- Create: `src/features/auth/get-current-user/get-current-user.use-case.ts`
- Create: `src/features/auth/get-current-user/get-current-user.endpoint.ts`
- Test: `tests/unit/auth/auth-use-cases.test.ts`

**Interfaces:**
- Consumes: `User`, `PublicUser`, `normalizeEmail`, `toPublicUser`, `ConflictError`, `UnauthorizedError`, `UserRepository`, `PasswordHasher`, `TokenService`, `Clock`, `IdGenerator`, `parseBody`, `AuthenticatedRequest`, `requireAuthUser`.
- Produces:
  - `RegisterUserUseCase`, `registerUserEndpoint(router, useCase)`
  - `LoginUserUseCase`, `loginUserEndpoint(router, useCase)`
  - `GetCurrentUserUseCase`, `getCurrentUserEndpoint(router, authMiddleware, useCase)`

- [ ] **Step 1: Write failing unit tests for all three auth use cases (zero DB, zero HTTP)**

Create `tests/unit/auth/auth-use-cases.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { RegisterUserUseCase } from '../../../src/features/auth/register-user/register-user.use-case.js';
import { LoginUserUseCase } from '../../../src/features/auth/login-user/login-user.use-case.js';
import { GetCurrentUserUseCase } from '../../../src/features/auth/get-current-user/get-current-user.use-case.js';
import { ConflictError, UnauthorizedError } from '../../../src/domain/errors.js';
import type { User } from '../../../src/domain/user.js';
import type { UserRepository } from '../../../src/crosscut/ports/user-repository.port.js';
import type { PasswordHasher, TokenService } from '../../../src/crosscut/ports/security.port.js';

function createFakes() {
  const users: User[] = [];
  let seq = 0;

  const userRepository: UserRepository = {
    findByEmail: (email) => users.find((u) => u.email === email) ?? null,
    findById: (id) => users.find((u) => u.id === id) ?? null,
    create: (user) => {
      users.push(user);
    },
  };

  const passwordHasher: PasswordHasher = {
    hash: async (plain) => `hashed:${plain}`,
    verify: async (plain, stored) => stored === `hashed:${plain}`,
  };

  const tokenService: TokenService = {
    sign: (payload) => `token:${payload.userId}`,
    verify: () => null,
  };

  const idGenerator = { next: () => `user-${++seq}` };
  const clock = { nowIso: () => '2026-11-30T12:00:00.000Z' };

  return { userRepository, passwordHasher, tokenService, idGenerator, clock };
}

describe('Auth vertical slice use cases', () => {
  it('registers a user with normalized email and rejects duplicate emails case-insensitively', async () => {
    const fakes = createFakes();
    const register = new RegisterUserUseCase(fakes);

    const result = await register.execute({
      name: '  Alice  ',
      email: '  Alice@Example.COM ',
      password: 'password123',
    });

    expect(result).toEqual({
      token: 'token:user-1',
      user: {
        id: 'user-1',
        name: 'Alice',
        email: 'alice@example.com',
        created_at: '2026-11-30T12:00:00.000Z',
      },
    });

    await expect(
      register.execute({
        name: 'Alice 2',
        email: 'ALICE@example.com',
        password: 'password123',
      }),
    ).rejects.toThrow(ConflictError);
  });

  it('logs in valid user and returns identical UnauthorizedError for unknown email or wrong password', async () => {
    const fakes = createFakes();
    const register = new RegisterUserUseCase(fakes);
    const login = new LoginUserUseCase(fakes);

    await register.execute({
      name: 'Alice',
      email: 'alice@example.com',
      password: 'password123',
    });

    const loggedIn = await login.execute({
      email: 'ALICE@example.com',
      password: 'password123',
    });
    expect(loggedIn.token).toBe('token:user-1');
    expect(loggedIn.user.email).toBe('alice@example.com');

    await expect(
      login.execute({ email: 'nobody@example.com', password: 'password123' }),
    ).rejects.toThrow(new UnauthorizedError('Invalid email or password'));

    await expect(
      login.execute({ email: 'alice@example.com', password: 'wrong' }),
    ).rejects.toThrow(new UnauthorizedError('Invalid email or password'));
  });

  it('returns current user or throws UnauthorizedError if missing', async () => {
    const fakes = createFakes();
    const register = new RegisterUserUseCase(fakes);
    const getMe = new GetCurrentUserUseCase(fakes);

    await register.execute({
      name: 'Alice',
      email: 'alice@example.com',
      password: 'password123',
    });

    const found = getMe.execute({ userId: 'user-1' });
    expect(found.user.email).toBe('alice@example.com');

    expect(() => getMe.execute({ userId: 'missing' })).toThrow(UnauthorizedError);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/unit/auth/auth-use-cases.test.ts`
Expected: FAIL — missing auth slice modules.

- [ ] **Step 3: Implement `register-user`, `login-user`, and `get-current-user` slices**

Create `src/features/auth/register-user/register-user.use-case.ts`:
```ts
import { ConflictError } from '../../../domain/errors.js';
import { normalizeEmail, toPublicUser, type PublicUser } from '../../../domain/user.js';
import type { PasswordHasher, TokenService } from '../../../crosscut/ports/security.port.js';
import type { Clock, IdGenerator } from '../../../crosscut/ports/system.port.js';
import type { UserRepository } from '../../../crosscut/ports/user-repository.port.js';

export interface RegisterUserInput {
  name: string;
  email: string;
  password: string;
}

export interface RegisterUserOutput {
  token: string;
  user: PublicUser;
}

export interface RegisterUserDeps {
  userRepository: UserRepository;
  passwordHasher: PasswordHasher;
  tokenService: TokenService;
  idGenerator: IdGenerator;
  clock: Clock;
}

export class RegisterUserUseCase {
  constructor(private readonly deps: RegisterUserDeps) {}

  async execute(input: RegisterUserInput): Promise<RegisterUserOutput> {
    const email = normalizeEmail(input.email);
    const existing = this.deps.userRepository.findByEmail(email);
    if (existing) {
      throw new ConflictError('An account with this email already exists');
    }

    const passwordHash = await this.deps.passwordHasher.hash(input.password);
    const user = {
      id: this.deps.idGenerator.next(),
      name: input.name.trim(),
      email,
      passwordHash,
      createdAt: this.deps.clock.nowIso(),
    };

    this.deps.userRepository.create(user);
    const token = this.deps.tokenService.sign({ userId: user.id, email: user.email });

    return { token, user: toPublicUser(user) };
  }
}
```

Create `src/features/auth/register-user/register-user.schema.ts`:
```ts
import { z } from 'zod';

export const registerUserSchema = z.object({
  name: z
    .string({ required_error: 'Name is required' })
    .trim()
    .min(1, 'Name is required')
    .max(100, 'Name must be at most 100 characters'),
  email: z
    .string({ required_error: 'Email is required' })
    .trim()
    .toLowerCase()
    .email('Must be a valid email address')
    .max(254, 'Email must be at most 254 characters'),
  password: z
    .string({ required_error: 'Password is required' })
    .min(8, 'Password must be at least 8 characters')
    .max(128, 'Password must be at most 128 characters'),
});
```

Create `src/features/auth/register-user/register-user.endpoint.ts`:
```ts
import type { Router } from 'express';
import { parseBody } from '../../../crosscut/http/validate.middleware.js';
import { registerUserSchema } from './register-user.schema.js';
import type { RegisterUserUseCase } from './register-user.use-case.js';

export function registerUserEndpoint(router: Router, useCase: RegisterUserUseCase): void {
  router.post('/api/auth/register', async (req, res) => {
    const input = parseBody(registerUserSchema, req.body);
    const result = await useCase.execute(input);
    res.status(201).json(result);
  });
}
```

Create `src/features/auth/login-user/login-user.use-case.ts`:
```ts
import { UnauthorizedError } from '../../../domain/errors.js';
import { normalizeEmail, toPublicUser, type PublicUser } from '../../../domain/user.js';
import type { PasswordHasher, TokenService } from '../../../crosscut/ports/security.port.js';
import type { UserRepository } from '../../../crosscut/ports/user-repository.port.js';

export interface LoginUserInput {
  email: string;
  password: string;
}

export interface LoginUserOutput {
  token: string;
  user: PublicUser;
}

export interface LoginUserDeps {
  userRepository: UserRepository;
  passwordHasher: PasswordHasher;
  tokenService: TokenService;
}

export class LoginUserUseCase {
  constructor(private readonly deps: LoginUserDeps) {}

  async execute(input: LoginUserInput): Promise<LoginUserOutput> {
    const email = normalizeEmail(input.email);
    const user = this.deps.userRepository.findByEmail(email);
    if (!user) {
      throw new UnauthorizedError('Invalid email or password');
    }

    const valid = await this.deps.passwordHasher.verify(input.password, user.passwordHash);
    if (!valid) {
      throw new UnauthorizedError('Invalid email or password');
    }

    const token = this.deps.tokenService.sign({ userId: user.id, email: user.email });
    return { token, user: toPublicUser(user) };
  }
}
```

Create `src/features/auth/login-user/login-user.schema.ts`:
```ts
import { z } from 'zod';

export const loginUserSchema = z.object({
  email: z
    .string({ required_error: 'Email is required' })
    .trim()
    .toLowerCase()
    .email('Must be a valid email address'),
  password: z
    .string({ required_error: 'Password is required' })
    .min(1, 'Password is required')
    .max(128, 'Password must be at most 128 characters'),
});
```

Create `src/features/auth/login-user/login-user.endpoint.ts`:
```ts
import type { Router } from 'express';
import { parseBody } from '../../../crosscut/http/validate.middleware.js';
import { loginUserSchema } from './login-user.schema.js';
import type { LoginUserUseCase } from './login-user.use-case.js';

export function loginUserEndpoint(router: Router, useCase: LoginUserUseCase): void {
  router.post('/api/auth/login', async (req, res) => {
    const input = parseBody(loginUserSchema, req.body);
    const result = await useCase.execute(input);
    res.status(200).json(result);
  });
}
```

Create `src/features/auth/get-current-user/get-current-user.use-case.ts`:
```ts
import { UnauthorizedError } from '../../../domain/errors.js';
import { toPublicUser, type PublicUser } from '../../../domain/user.js';
import type { UserRepository } from '../../../crosscut/ports/user-repository.port.js';

export interface GetCurrentUserInput {
  userId: string;
}

export interface GetCurrentUserOutput {
  user: PublicUser;
}

export class GetCurrentUserUseCase {
  constructor(private readonly deps: { userRepository: UserRepository }) {}

  execute(input: GetCurrentUserInput): GetCurrentUserOutput {
    const user = this.deps.userRepository.findById(input.userId);
    if (!user) {
      throw new UnauthorizedError('Invalid or expired token');
    }
    return { user: toPublicUser(user) };
  }
}
```

Create `src/features/auth/get-current-user/get-current-user.endpoint.ts`:
```ts
import type { RequestHandler, Router } from 'express';
import {
  requireAuthUser,
  type AuthenticatedRequest,
} from '../../../crosscut/http/auth.middleware.js';
import type { GetCurrentUserUseCase } from './get-current-user.use-case.js';

export function getCurrentUserEndpoint(
  router: Router,
  authMiddleware: RequestHandler,
  useCase: GetCurrentUserUseCase,
): void {
  router.get('/api/auth/me', authMiddleware, (req: AuthenticatedRequest, res) => {
    const authUser = requireAuthUser(req);
    const result = useCase.execute({ userId: authUser.userId });
    res.status(200).json(result);
  });
}
```

- [ ] **Step 4: Run tests and typecheck**

Run: `npx vitest run tests/unit/auth/auth-use-cases.test.ts`
Expected: PASS (all 3 tests pass).

Run: `npm run typecheck`
Expected: PASS.

- [ ] **Step 5: Commit**

Run:
```powershell
git add src/features/auth/ tests/unit/auth/auth-use-cases.test.ts
git commit -m "feat(auth): add register, login, and current-user vertical slices"
```

---

### Task 6: Task Vertical Slices (`create-task`, `list-tasks`, `get-task`, `update-task`, `delete-task`)

**Files:**
- Create: `src/features/tasks/create-task/create-task.use-case.ts`
- Create: `src/features/tasks/create-task/create-task.schema.ts`
- Create: `src/features/tasks/create-task/create-task.endpoint.ts`
- Create: `src/features/tasks/list-tasks/list-tasks.use-case.ts`
- Create: `src/features/tasks/list-tasks/list-tasks.schema.ts`
- Create: `src/features/tasks/list-tasks/list-tasks.endpoint.ts`
- Create: `src/features/tasks/get-task/get-task.use-case.ts`
- Create: `src/features/tasks/get-task/get-task.schema.ts`
- Create: `src/features/tasks/get-task/get-task.endpoint.ts`
- Create: `src/features/tasks/update-task/update-task.use-case.ts`
- Create: `src/features/tasks/update-task/update-task.schema.ts`
- Create: `src/features/tasks/update-task/update-task.endpoint.ts`
- Create: `src/features/tasks/delete-task/delete-task.use-case.ts`
- Create: `src/features/tasks/delete-task/delete-task.schema.ts`
- Create: `src/features/tasks/delete-task/delete-task.endpoint.ts`
- Test: `tests/unit/tasks/task-use-cases.test.ts`

**Interfaces:**
- Consumes: `Task`, `TaskDto`, `TASK_STATUSES`, `isValidCalendarDate`, `createTaskEntity`, `applyTaskUpdate`, `toTaskDto`, `NotFoundError`, `DomainValidationError`, `TaskRepository`, `TASK_SORT_OPTIONS`, `Clock`, `IdGenerator`, `parseBody`, `parseQuery`, `parseParams`, `requireAuthUser`.
- Produces:
  - `CreateTaskUseCase`, `createTaskEndpoint(router, authMiddleware, useCase)`
  - `ListTasksUseCase`, `listTasksEndpoint(router, authMiddleware, useCase)`
  - `GetTaskUseCase`, `getTaskEndpoint(router, authMiddleware, useCase)`
  - `UpdateTaskUseCase`, `updateTaskEndpoint(router, authMiddleware, useCase)`
  - `DeleteTaskUseCase`, `deleteTaskEndpoint(router, authMiddleware, useCase)`

- [ ] **Step 1: Write failing unit tests for all five task use cases**

Create `tests/unit/tasks/task-use-cases.test.ts`:
```ts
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/unit/tasks/task-use-cases.test.ts`
Expected: FAIL — missing task slice modules.

- [ ] **Step 3: Implement `create-task` slice**

Create `src/features/tasks/create-task/create-task.use-case.ts`:
```ts
import { createTaskEntity, toTaskDto, type TaskDto, type TaskStatus } from '../../../domain/task.js';
import type { Clock, IdGenerator } from '../../../crosscut/ports/system.port.js';
import type { TaskRepository } from '../../../crosscut/ports/task-repository.port.js';

export interface CreateTaskInput {
  userId: string;
  title: string;
  description?: string;
  status?: TaskStatus;
  dueDate?: string | null;
}

export interface CreateTaskOutput {
  data: TaskDto;
}

export interface CreateTaskDeps {
  taskRepository: TaskRepository;
  idGenerator: IdGenerator;
  clock: Clock;
}

export class CreateTaskUseCase {
  constructor(private readonly deps: CreateTaskDeps) {}

  execute(input: CreateTaskInput): CreateTaskOutput {
    const task = createTaskEntity({
      id: this.deps.idGenerator.next(),
      userId: input.userId,
      title: input.title,
      description: input.description,
      status: input.status,
      dueDate: input.dueDate,
      nowIso: this.deps.clock.nowIso(),
    });
    this.deps.taskRepository.create(task);
    return { data: toTaskDto(task) };
  }
}
```

Create `src/features/tasks/create-task/create-task.schema.ts`:
```ts
import { z } from 'zod';
import { isValidCalendarDate, TASK_STATUSES } from '../../../domain/task.js';

const dueDateSchema = z
  .string()
  .refine(isValidCalendarDate, 'Must be a valid YYYY-MM-DD calendar date')
  .nullable();

export const createTaskSchema = z.object({
  title: z
    .string({ required_error: 'Title is required' })
    .trim()
    .min(1, 'Title is required')
    .max(200, 'Title must be at most 200 characters'),
  description: z.string().max(2000, 'Description must be at most 2000 characters').optional(),
  status: z.enum(TASK_STATUSES).optional(),
  due_date: dueDateSchema.optional(),
});
```

Create `src/features/tasks/create-task/create-task.endpoint.ts`:
```ts
import type { RequestHandler, Router } from 'express';
import {
  requireAuthUser,
  type AuthenticatedRequest,
} from '../../../crosscut/http/auth.middleware.js';
import { parseBody } from '../../../crosscut/http/validate.middleware.js';
import { createTaskSchema } from './create-task.schema.js';
import type { CreateTaskUseCase } from './create-task.use-case.js';

export function createTaskEndpoint(
  router: Router,
  authMiddleware: RequestHandler,
  useCase: CreateTaskUseCase,
): void {
  router.post('/api/tasks', authMiddleware, (req: AuthenticatedRequest, res) => {
    const authUser = requireAuthUser(req);
    const body = parseBody(createTaskSchema, req.body);
    const result = useCase.execute({
      userId: authUser.userId,
      title: body.title,
      description: body.description,
      status: body.status,
      dueDate: body.due_date,
    });
    res.status(201).json(result);
  });
}
```

- [ ] **Step 4: Implement `list-tasks` and `get-task` slices**

Create `src/features/tasks/list-tasks/list-tasks.use-case.ts`:
```ts
import { toTaskDto, type TaskDto, type TaskStatus } from '../../../domain/task.js';
import type { TaskRepository, TaskSortOption } from '../../../crosscut/ports/task-repository.port.js';

export interface ListTasksInput {
  userId: string;
  status?: TaskStatus;
  search?: string;
  sort: TaskSortOption;
  limit: number;
  offset: number;
}

export interface ListTasksOutput {
  data: TaskDto[];
  meta: {
    total: number;
    limit: number;
    offset: number;
  };
}

export class ListTasksUseCase {
  constructor(private readonly deps: { taskRepository: TaskRepository }) {}

  execute(input: ListTasksInput): ListTasksOutput {
    const { items, total } = this.deps.taskRepository.listForUser(input);
    return {
      data: items.map(toTaskDto),
      meta: {
        total,
        limit: input.limit,
        offset: input.offset,
      },
    };
  }
}
```

Create `src/features/tasks/list-tasks/list-tasks.schema.ts`:
```ts
import { z } from 'zod';
import { TASK_STATUSES } from '../../../domain/task.js';
import { TASK_SORT_OPTIONS } from '../../../crosscut/ports/task-repository.port.js';

export const listTasksQuerySchema = z.object({
  status: z.enum(TASK_STATUSES).optional(),
  search: z.string().trim().max(100, 'Search must be at most 100 characters').optional(),
  sort: z.enum(TASK_SORT_OPTIONS).default('created_at_desc'),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});
```

Create `src/features/tasks/list-tasks/list-tasks.endpoint.ts`:
```ts
import type { RequestHandler, Router } from 'express';
import {
  requireAuthUser,
  type AuthenticatedRequest,
} from '../../../crosscut/http/auth.middleware.js';
import { parseQuery } from '../../../crosscut/http/validate.middleware.js';
import { listTasksQuerySchema } from './list-tasks.schema.js';
import type { ListTasksUseCase } from './list-tasks.use-case.js';

export function listTasksEndpoint(
  router: Router,
  authMiddleware: RequestHandler,
  useCase: ListTasksUseCase,
): void {
  router.get('/api/tasks', authMiddleware, (req: AuthenticatedRequest, res) => {
    const authUser = requireAuthUser(req);
    const query = parseQuery(listTasksQuerySchema, req.query);
    const result = useCase.execute({
      userId: authUser.userId,
      status: query.status,
      search: query.search || undefined,
      sort: query.sort,
      limit: query.limit,
      offset: query.offset,
    });
    res.status(200).json(result);
  });
}
```

Create `src/features/tasks/get-task/get-task.use-case.ts`:
```ts
import { NotFoundError } from '../../../domain/errors.js';
import { toTaskDto, type TaskDto } from '../../../domain/task.js';
import type { TaskRepository } from '../../../crosscut/ports/task-repository.port.js';

export interface GetTaskInput {
  userId: string;
  taskId: string;
}

export interface GetTaskOutput {
  data: TaskDto;
}

export class GetTaskUseCase {
  constructor(private readonly deps: { taskRepository: TaskRepository }) {}

  execute(input: GetTaskInput): GetTaskOutput {
    const task = this.deps.taskRepository.findByIdForUser(input.taskId, input.userId);
    if (!task) {
      throw new NotFoundError('Task not found');
    }
    return { data: toTaskDto(task) };
  }
}
```

Create `src/features/tasks/get-task/get-task.schema.ts`:
```ts
import { z } from 'zod';

export const getTaskParamsSchema = z.object({
  id: z.string().uuid('Task id must be a valid UUID'),
});
```

Create `src/features/tasks/get-task/get-task.endpoint.ts`:
```ts
import type { RequestHandler, Router } from 'express';
import {
  requireAuthUser,
  type AuthenticatedRequest,
} from '../../../crosscut/http/auth.middleware.js';
import { parseParams } from '../../../crosscut/http/validate.middleware.js';
import { getTaskParamsSchema } from './get-task.schema.js';
import type { GetTaskUseCase } from './get-task.use-case.js';

export function getTaskEndpoint(
  router: Router,
  authMiddleware: RequestHandler,
  useCase: GetTaskUseCase,
): void {
  router.get('/api/tasks/:id', authMiddleware, (req: AuthenticatedRequest, res) => {
    const authUser = requireAuthUser(req);
    const params = parseParams(getTaskParamsSchema, req.params);
    const result = useCase.execute({
      userId: authUser.userId,
      taskId: params.id,
    });
    res.status(200).json(result);
  });
}
```

- [ ] **Step 5: Implement `update-task` and `delete-task` slices**

Create `src/features/tasks/update-task/update-task.use-case.ts`:
```ts
import { NotFoundError } from '../../../domain/errors.js';
import { applyTaskUpdate, toTaskDto, type TaskDto, type TaskStatus } from '../../../domain/task.js';
import type { Clock } from '../../../crosscut/ports/system.port.js';
import type { TaskRepository } from '../../../crosscut/ports/task-repository.port.js';

export interface UpdateTaskInput {
  userId: string;
  taskId: string;
  title?: string;
  description?: string;
  status?: TaskStatus;
  dueDate?: string | null;
}

export interface UpdateTaskOutput {
  data: TaskDto;
}

export interface UpdateTaskDeps {
  taskRepository: TaskRepository;
  clock: Clock;
}

export class UpdateTaskUseCase {
  constructor(private readonly deps: UpdateTaskDeps) {}

  execute(input: UpdateTaskInput): UpdateTaskOutput {
    const existing = this.deps.taskRepository.findByIdForUser(input.taskId, input.userId);
    if (!existing) {
      throw new NotFoundError('Task not found');
    }

    const updated = applyTaskUpdate(
      existing,
      {
        title: input.title,
        description: input.description,
        status: input.status,
        dueDate: input.dueDate,
      },
      this.deps.clock.nowIso(),
    );

    const saved = this.deps.taskRepository.updateForUser(updated);
    if (!saved) {
      throw new NotFoundError('Task not found');
    }

    return { data: toTaskDto(updated) };
  }
}
```

Create `src/features/tasks/update-task/update-task.schema.ts`:
```ts
import { z } from 'zod';
import { isValidCalendarDate, TASK_STATUSES } from '../../../domain/task.js';

export const updateTaskParamsSchema = z.object({
  id: z.string().uuid('Task id must be a valid UUID'),
});

const titleField = z
  .string()
  .trim()
  .min(1, 'Title is required')
  .max(200, 'Title must be at most 200 characters');

const descriptionField = z.string().max(2000, 'Description must be at most 2000 characters');
const statusField = z.enum(TASK_STATUSES);
const dueDateField = z
  .string()
  .refine(isValidCalendarDate, 'Must be a valid YYYY-MM-DD calendar date')
  .nullable();

export const putTaskSchema = z.object({
  title: titleField,
  description: descriptionField,
  status: statusField,
  due_date: dueDateField,
});

export const patchTaskSchema = z
  .object({
    title: titleField.optional(),
    description: descriptionField.optional(),
    status: statusField.optional(),
    due_date: dueDateField.optional(),
  })
  .refine(
    (data) =>
      data.title !== undefined ||
      data.description !== undefined ||
      data.status !== undefined ||
      data.due_date !== undefined,
    { message: 'At least one field must be provided to update' },
  );
```

Create `src/features/tasks/update-task/update-task.endpoint.ts`:
```ts
import type { RequestHandler, Router } from 'express';
import {
  requireAuthUser,
  type AuthenticatedRequest,
} from '../../../crosscut/http/auth.middleware.js';
import { parseBody, parseParams } from '../../../crosscut/http/validate.middleware.js';
import { patchTaskSchema, putTaskSchema, updateTaskParamsSchema } from './update-task.schema.js';
import type { UpdateTaskUseCase } from './update-task.use-case.js';

export function updateTaskEndpoint(
  router: Router,
  authMiddleware: RequestHandler,
  useCase: UpdateTaskUseCase,
): void {
  router.put('/api/tasks/:id', authMiddleware, (req: AuthenticatedRequest, res) => {
    const authUser = requireAuthUser(req);
    const params = parseParams(updateTaskParamsSchema, req.params);
    const body = parseBody(putTaskSchema, req.body);
    const result = useCase.execute({
      userId: authUser.userId,
      taskId: params.id,
      title: body.title,
      description: body.description,
      status: body.status,
      dueDate: body.due_date,
    });
    res.status(200).json(result);
  });

  router.patch('/api/tasks/:id', authMiddleware, (req: AuthenticatedRequest, res) => {
    const authUser = requireAuthUser(req);
    const params = parseParams(updateTaskParamsSchema, req.params);
    const body = parseBody(patchTaskSchema, req.body);
    const result = useCase.execute({
      userId: authUser.userId,
      taskId: params.id,
      title: body.title,
      description: body.description,
      status: body.status,
      dueDate: body.due_date,
    });
    res.status(200).json(result);
  });
}
```

Create `src/features/tasks/delete-task/delete-task.use-case.ts`:
```ts
import { NotFoundError } from '../../../domain/errors.js';
import type { TaskRepository } from '../../../crosscut/ports/task-repository.port.js';

export interface DeleteTaskInput {
  userId: string;
  taskId: string;
}

export class DeleteTaskUseCase {
  constructor(private readonly deps: { taskRepository: TaskRepository }) {}

  execute(input: DeleteTaskInput): void {
    const deleted = this.deps.taskRepository.deleteForUser(input.taskId, input.userId);
    if (!deleted) {
      throw new NotFoundError('Task not found');
    }
  }
}
```

Create `src/features/tasks/delete-task/delete-task.schema.ts`:
```ts
import { z } from 'zod';

export const deleteTaskParamsSchema = z.object({
  id: z.string().uuid('Task id must be a valid UUID'),
});
```

Create `src/features/tasks/delete-task/delete-task.endpoint.ts`:
```ts
import type { RequestHandler, Router } from 'express';
import {
  requireAuthUser,
  type AuthenticatedRequest,
} from '../../../crosscut/http/auth.middleware.js';
import { parseParams } from '../../../crosscut/http/validate.middleware.js';
import { deleteTaskParamsSchema } from './delete-task.schema.js';
import type { DeleteTaskUseCase } from './delete-task.use-case.js';

export function deleteTaskEndpoint(
  router: Router,
  authMiddleware: RequestHandler,
  useCase: DeleteTaskUseCase,
): void {
  router.delete('/api/tasks/:id', authMiddleware, (req: AuthenticatedRequest, res) => {
    const authUser = requireAuthUser(req);
    const params = parseParams(deleteTaskParamsSchema, req.params);
    useCase.execute({
      userId: authUser.userId,
      taskId: params.id,
    });
    res.status(204).send();
  });
}
```

- [ ] **Step 6: Run tests and typecheck**

Run: `npx vitest run tests/unit/tasks/task-use-cases.test.ts`
Expected: PASS.

Run: `npm run typecheck`
Expected: PASS.

- [ ] **Step 7: Commit**

Run:
```powershell
git add src/features/tasks/ tests/unit/tasks/task-use-cases.test.ts
git commit -m "feat(tasks): add create, list, get, update, and delete task vertical slices"
```

---

### Task 7: Composition Root, Entrypoint & Full HTTP Integration Tests

**Files:**
- Create: `src/composition-root.ts`
- Create: `src/index.ts`
- Test: `tests/integration/health.integration.test.ts`
- Test: `tests/integration/auth.integration.test.ts`
- Test: `tests/integration/tasks.integration.test.ts`

**Interfaces:**
- Consumes: All crosscut adapters, `createHttpApp`, `PUBLIC_DIR`, `createAuthMiddleware`, `apiNotFoundHandler`, `errorHandler`, `seedDemoData`, and all 8 vertical slices.
- Produces:
  - `ComposedApp` (`{ app: Express; db: DatabaseSync; close: () => void }`)
  - `createApp(options?: { config?: Partial<AppConfig> }): Promise<ComposedApp>`

- [ ] **Step 1: Write failing integration tests (`health`, `auth`, `tasks`)**

Create `tests/integration/health.integration.test.ts`:
```ts
import { afterEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp, type ComposedApp } from '../../src/composition-root.js';

describe('Health integration', () => {
  let composed: ComposedApp | undefined;

  afterEach(() => {
    composed?.close();
    composed = undefined;
  });

  it('returns 200 ok on GET /api/health and 404 JSON on unknown /api route', async () => {
    composed = await createApp({
      config: { dbPath: ':memory:', seedDemoData: false, nodeEnv: 'test' },
    });

    const health = await request(composed.app).get('/api/health');
    expect(health.status).toBe(200);
    expect(health.body).toEqual({ status: 'ok' });

    const missing = await request(composed.app).get('/api/unknown-route');
    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe('NOT_FOUND');
  });
});
```

Create `tests/integration/auth.integration.test.ts`:
```ts
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp, type ComposedApp } from '../../src/composition-root.js';

describe('Auth API integration', () => {
  let composed: ComposedApp;

  beforeEach(async () => {
    composed = await createApp({
      config: { dbPath: ':memory:', seedDemoData: false, nodeEnv: 'test', jwtSecret: 'test-secret-123456' },
    });
  });

  afterEach(() => {
    composed.close();
  });

  it('registers, prevents duplicate email (case-insensitive), logs in, and resolves /api/auth/me', async () => {
    const reg = await request(composed.app).post('/api/auth/register').send({
      name: 'Alice',
      email: 'Alice@Example.com',
      password: 'password123',
    });
    expect(reg.status).toBe(201);
    expect(reg.body.token).toBeTypeOf('string');
    expect(reg.body.user.email).toBe('alice@example.com');
    expect(reg.body.user.password_hash).toBeUndefined();

    // Duplicate email (different casing) -> 409
    const dup = await request(composed.app).post('/api/auth/register').send({
      name: 'Alice 2',
      email: 'alice@example.com',
      password: 'password123',
    });
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('CONFLICT');

    // Login success
    const login = await request(composed.app).post('/api/auth/login').send({
      email: 'ALICE@EXAMPLE.COM',
      password: 'password123',
    });
    expect(login.status).toBe(200);
    expect(login.body.token).toBeTypeOf('string');

    // Login wrong password vs unknown email return identical 401 message
    const wrongPass = await request(composed.app).post('/api/auth/login').send({
      email: 'alice@example.com',
      password: 'wrong-password',
    });
    const wrongEmail = await request(composed.app).post('/api/auth/login').send({
      email: 'nobody@example.com',
      password: 'password123',
    });
    expect(wrongPass.status).toBe(401);
    expect(wrongEmail.status).toBe(401);
    expect(wrongPass.body.error.message).toBe(wrongEmail.body.error.message);

    // /api/auth/me with valid token
    const me = await request(composed.app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${login.body.token}`);
    expect(me.status).toBe(200);
    expect(me.body.user.email).toBe('alice@example.com');

    // /api/auth/me without token -> 401
    const unauth = await request(composed.app).get('/api/auth/me');
    expect(unauth.status).toBe(401);
  });

  it('rejects expired JWT tokens on /api/auth/me', async () => {
    composed.close();
    composed = await createApp({
      config: {
        dbPath: ':memory:',
        seedDemoData: false,
        nodeEnv: 'test',
        jwtSecret: 'test-secret-123456',
        jwtExpiresIn: '-1s',
      },
    });

    const reg = await request(composed.app).post('/api/auth/register').send({
      name: 'Expired',
      email: 'expired@example.com',
      password: 'password123',
    });
    const me = await request(composed.app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${reg.body.token}`);
    expect(me.status).toBe(401);
    expect(me.body.error.code).toBe('UNAUTHORIZED');
  });
});
```

Create `tests/integration/tasks.integration.test.ts`:
```ts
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
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/integration/`
Expected: FAIL — missing `src/composition-root.ts`.

- [ ] **Step 3: Implement `src/composition-root.ts` and `src/index.ts`**

Create `src/composition-root.ts`:
```ts
import type { Express } from 'express';
import { existsSync } from 'node:fs';
import path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { loadConfig, type AppConfig } from './crosscut/config.js';
import { createAuthMiddleware } from './crosscut/http/auth.middleware.js';
import { createHttpApp, PUBLIC_DIR } from './crosscut/http/create-http-app.js';
import { apiNotFoundHandler, errorHandler } from './crosscut/http/error-handler.js';
import { openDatabase } from './crosscut/persistence/database.js';
import { seedDemoData } from './crosscut/persistence/seed.js';
import { SqliteTaskRepository } from './crosscut/persistence/sqlite-task.repository.js';
import { SqliteUserRepository } from './crosscut/persistence/sqlite-user.repository.js';
import { JwtTokenService } from './crosscut/security/jwt-token-service.js';
import { ScryptPasswordHasher } from './crosscut/security/scrypt-password-hasher.js';
import { SystemClock } from './crosscut/system/system-clock.js';
import { UuidGenerator } from './crosscut/system/uuid-generator.js';
import { getCurrentUserEndpoint } from './features/auth/get-current-user/get-current-user.endpoint.js';
import { GetCurrentUserUseCase } from './features/auth/get-current-user/get-current-user.use-case.js';
import { loginUserEndpoint } from './features/auth/login-user/login-user.endpoint.js';
import { LoginUserUseCase } from './features/auth/login-user/login-user.use-case.js';
import { registerUserEndpoint } from './features/auth/register-user/register-user.endpoint.js';
import { RegisterUserUseCase } from './features/auth/register-user/register-user.use-case.js';
import { createTaskEndpoint } from './features/tasks/create-task/create-task.endpoint.js';
import { CreateTaskUseCase } from './features/tasks/create-task/create-task.use-case.js';
import { deleteTaskEndpoint } from './features/tasks/delete-task/delete-task.endpoint.js';
import { DeleteTaskUseCase } from './features/tasks/delete-task/delete-task.use-case.js';
import { getTaskEndpoint } from './features/tasks/get-task/get-task.endpoint.js';
import { GetTaskUseCase } from './features/tasks/get-task/get-task.use-case.js';
import { listTasksEndpoint } from './features/tasks/list-tasks/list-tasks.endpoint.js';
import { ListTasksUseCase } from './features/tasks/list-tasks/list-tasks.use-case.js';
import { updateTaskEndpoint } from './features/tasks/update-task/update-task.endpoint.js';
import { UpdateTaskUseCase } from './features/tasks/update-task/update-task.use-case.js';

export interface CreateAppOptions {
  config?: Partial<AppConfig>;
}

export interface ComposedApp {
  app: Express;
  db: DatabaseSync;
  config: AppConfig;
  close: () => void;
}

export async function createApp(options: CreateAppOptions = {}): Promise<ComposedApp> {
  const config: AppConfig = {
    ...loadConfig(),
    ...options.config,
  };

  const db = openDatabase(config.dbPath);

  // Outer adapters
  const userRepository = new SqliteUserRepository(db);
  const taskRepository = new SqliteTaskRepository(db);
  const passwordHasher = new ScryptPasswordHasher();
  const tokenService = new JwtTokenService(config.jwtSecret, config.jwtExpiresIn);
  const clock = new SystemClock();
  const idGenerator = new UuidGenerator();

  if (config.seedDemoData) {
    await seedDemoData({
      userRepository,
      taskRepository,
      passwordHasher,
      idGenerator,
      clock,
    });
  }

  // Use cases
  const registerUserUseCase = new RegisterUserUseCase({
    userRepository,
    passwordHasher,
    tokenService,
    idGenerator,
    clock,
  });
  const loginUserUseCase = new LoginUserUseCase({
    userRepository,
    passwordHasher,
    tokenService,
  });
  const getCurrentUserUseCase = new GetCurrentUserUseCase({ userRepository });

  const createTaskUseCase = new CreateTaskUseCase({ taskRepository, idGenerator, clock });
  const listTasksUseCase = new ListTasksUseCase({ taskRepository });
  const getTaskUseCase = new GetTaskUseCase({ taskRepository });
  const updateTaskUseCase = new UpdateTaskUseCase({ taskRepository, clock });
  const deleteTaskUseCase = new DeleteTaskUseCase({ taskRepository });

  // HTTP delivery adapter
  const app = createHttpApp();
  const authMiddleware = createAuthMiddleware(tokenService, userRepository);

  registerUserEndpoint(app, registerUserUseCase);
  loginUserEndpoint(app, loginUserUseCase);
  getCurrentUserEndpoint(app, authMiddleware, getCurrentUserUseCase);

  createTaskEndpoint(app, authMiddleware, createTaskUseCase);
  listTasksEndpoint(app, authMiddleware, listTasksUseCase);
  getTaskEndpoint(app, authMiddleware, getTaskUseCase);
  updateTaskEndpoint(app, authMiddleware, updateTaskUseCase);
  deleteTaskEndpoint(app, authMiddleware, deleteTaskUseCase);

  app.use('/api', apiNotFoundHandler);

  // Non-API GET fallback to Alpine.js SPA shell
  const indexHtmlPath = path.join(PUBLIC_DIR, 'index.html');
  app.get('/{*splat}', (_req, res, next) => {
    if (existsSync(indexHtmlPath)) {
      res.sendFile(indexHtmlPath);
      return;
    }
    next();
  });

  app.use(errorHandler);

  return {
    app,
    db,
    config,
    close: () => {
      db.close();
    },
  };
}
```

Create `src/index.ts`:
```ts
import { createApp } from './composition-root.js';

async function main(): Promise<void> {
  const { app, config, close } = await createApp();

  if (config.isDefaultJwtSecret && config.nodeEnv !== 'test') {
    console.warn(
      '[Warning] Using default development JWT_SECRET. Set JWT_SECRET in production environments.',
    );
  }

  const server = app.listen(config.port, () => {
    console.log(`Task Manager API + UI listening on http://localhost:${config.port}`);
  });

  const shutdown = (): void => {
    server.close(() => {
      close();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
```

- [ ] **Step 4: Run all tests, typecheck, and build**

Run: `npm test`
Expected: PASS — all unit and integration tests pass.

Run: `npm run typecheck`
Expected: PASS.

Run: `npm run build`
Expected: PASS — compiles `dist/` cleanly.

- [ ] **Step 5: Commit**

Run:
```powershell
git add src/composition-root.ts src/index.ts tests/integration/
git commit -m "feat(app): wire composition root, entrypoint, and full HTTP integration tests"
```

---

### Task 8: Alpine.js Static Frontend UI & README

**Files:**
- Create: `public/api.js`
- Create: `public/app.js`
- Create: `public/styles.css`
- Create: `public/index.html`
- Create: `README.md`
- Test: `tests/integration/static-ui.integration.test.ts`

**Interfaces:**
- Consumes: REST API endpoints (`/api/auth/register`, `/api/auth/login`, `/api/auth/me`, `/api/tasks`, `/api/tasks/:id`) and `/vendor/alpine.min.js`.
- Produces: Static Alpine.js task manager UI at `/` and project `README.md`.

- [ ] **Step 1: Write failing integration test for static UI & Alpine vendor bundle serving**

Create `tests/integration/static-ui.integration.test.ts`:
```ts
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp, type ComposedApp } from '../../src/composition-root.js';

describe('Static Alpine.js UI serving', () => {
  let composed: ComposedApp;

  beforeEach(async () => {
    composed = await createApp({
      config: { dbPath: ':memory:', seedDemoData: false, nodeEnv: 'test' },
    });
  });

  afterEach(() => {
    composed.close();
  });

  it('serves index.html, self-hosted Alpine.js vendor bundle, and static JS/CSS assets', async () => {
    const html = await request(composed.app).get('/');
    expect(html.status).toBe(200);
    expect(html.headers['content-type']).toContain('text/html');
    expect(html.text).toContain('x-data="taskApp()"');
    expect(html.text).toContain('/vendor/alpine.min.js');
    expect(html.headers['content-security-policy']).toContain("'unsafe-eval'");

    const alpine = await request(composed.app).get('/vendor/alpine.min.js');
    expect(alpine.status).toBe(200);
    expect(alpine.headers['content-type']).toContain('javascript');

    const apiJs = await request(composed.app).get('/api.js');
    expect(apiJs.status).toBe(200);

    const appJs = await request(composed.app).get('/app.js');
    expect(appJs.status).toBe(200);

    const css = await request(composed.app).get('/styles.css');
    expect(css.status).toBe(200);
    expect(css.headers['content-type']).toContain('text/css');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/integration/static-ui.integration.test.ts`
Expected: FAIL — `GET /` returns 404 because `public/index.html` does not exist yet.

- [ ] **Step 3: Create `public/api.js`, `public/app.js`, `public/styles.css`, and `public/index.html`**

Create `public/api.js`:
```js
(function () {
  const TOKEN_KEY = 'task_manager_token';
  let onUnauthorized = null;

  function getToken() {
    return localStorage.getItem(TOKEN_KEY);
  }

  function setToken(token) {
    if (token) {
      localStorage.setItem(TOKEN_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_KEY);
    }
  }

  async function request(path, options = {}) {
    const headers = { ...(options.headers || {}) };
    const token = getToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    if (options.body !== undefined && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }

    const response = await fetch(path, {
      ...options,
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });

    if (response.status === 204) {
      return null;
    }

    const payload = await response.json().catch(() => null);

    if (!response.ok) {
      if (response.status === 401 && !options.skipAuthReset) {
        setToken(null);
        if (typeof onUnauthorized === 'function') {
          onUnauthorized();
        }
      }
      const err = payload?.error || {};
      const error = new Error(err.message || `Request failed (${response.status})`);
      error.status = response.status;
      error.code = err.code || 'REQUEST_ERROR';
      error.details = Array.isArray(err.details) ? err.details : [];
      throw error;
    }

    return payload;
  }

  window.taskApi = {
    getToken,
    setToken,
    setOnUnauthorized(cb) {
      onUnauthorized = cb;
    },
    register(data) {
      return request('/api/auth/register', { method: 'POST', body: data, skipAuthReset: true });
    },
    login(data) {
      return request('/api/auth/login', { method: 'POST', body: data, skipAuthReset: true });
    },
    me() {
      return request('/api/auth/me', { method: 'GET' });
    },
    listTasks(filters) {
      const params = new URLSearchParams();
      if (filters.status) params.set('status', filters.status);
      if (filters.search && filters.search.trim()) params.set('search', filters.search.trim());
      if (filters.sort) params.set('sort', filters.sort);
      const qs = params.toString();
      return request(`/api/tasks${qs ? `?${qs}` : ''}`, { method: 'GET' });
    },
    createTask(data) {
      return request('/api/tasks', { method: 'POST', body: data });
    },
    updateTask(id, data) {
      return request(`/api/tasks/${encodeURIComponent(id)}`, { method: 'PATCH', body: data });
    },
    deleteTask(id) {
      return request(`/api/tasks/${encodeURIComponent(id)}`, { method: 'DELETE' });
    },
  };
})();
```

Create `public/app.js`:
```js
function localTodayYyyyMmDd() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

window.taskApp = function taskApp() {
  return {
    user: null,
    authMode: 'login',
    authForm: { name: '', email: '', password: '' },
    authLoading: false,
    authError: '',

    tasks: [],
    total: 0,
    filters: { status: '', search: '', sort: 'created_at_desc' },
    isLoading: false,
    errorBanner: '',
    searchTimer: null,

    isModalOpen: false,
    editingTaskId: null,
    savingTask: false,
    taskForm: { title: '', description: '', status: 'todo', due_date: '' },
    fieldErrors: {},
    confirmDeleteId: null,

    async init() {
      window.taskApi.setOnUnauthorized(() => {
        this.user = null;
        this.tasks = [];
        this.total = 0;
        this.authError = 'Your session expired. Please sign in again.';
      });

      if (window.taskApi.getToken()) {
        try {
          const { user } = await window.taskApi.me();
          this.user = user;
          await this.loadTasks();
        } catch {
          window.taskApi.setToken(null);
        }
      }
    },

    switchAuthMode(mode) {
      this.authMode = mode;
      this.authError = '';
    },

    async demoLogin(email) {
      this.authMode = 'login';
      this.authForm.email = email;
      this.authForm.password = 'password123';
      await this.submitAuth();
    },

    async submitAuth() {
      this.authError = '';
      this.authLoading = true;
      try {
        const res =
          this.authMode === 'register'
            ? await window.taskApi.register({
                name: this.authForm.name,
                email: this.authForm.email,
                password: this.authForm.password,
              })
            : await window.taskApi.login({
                email: this.authForm.email,
                password: this.authForm.password,
              });

        window.taskApi.setToken(res.token);
        this.user = res.user;
        this.authForm = { name: '', email: '', password: '' };
        await this.loadTasks();
      } catch (err) {
        const firstDetail = err.details?.[0]?.message;
        this.authError = firstDetail || err.message;
      } finally {
        this.authLoading = false;
      }
    },

    signOut() {
      window.taskApi.setToken(null);
      this.user = null;
      this.tasks = [];
      this.total = 0;
      this.errorBanner = '';
      this.confirmDeleteId = null;
    },

    async loadTasks() {
      this.isLoading = true;
      this.errorBanner = '';
      try {
        const res = await window.taskApi.listTasks(this.filters);
        this.tasks = res.data;
        this.total = res.meta.total;
      } catch (err) {
        this.errorBanner = err.message;
      } finally {
        this.isLoading = false;
      }
    },

    setStatusFilter(status) {
      this.filters.status = status;
      this.loadTasks();
    },

    onSearchInput() {
      clearTimeout(this.searchTimer);
      this.searchTimer = setTimeout(() => this.loadTasks(), 250);
    },

    openCreateModal() {
      this.editingTaskId = null;
      this.taskForm = { title: '', description: '', status: 'todo', due_date: '' };
      this.fieldErrors = {};
      this.isModalOpen = true;
    },

    openEditModal(task) {
      this.editingTaskId = task.id;
      this.taskForm = {
        title: task.title,
        description: task.description || '',
        status: task.status,
        due_date: task.due_date || '',
      };
      this.fieldErrors = {};
      this.isModalOpen = true;
    },

    closeModal() {
      this.isModalOpen = false;
      this.editingTaskId = null;
      this.fieldErrors = {};
    },

    async saveTask() {
      this.savingTask = true;
      this.fieldErrors = {};
      this.errorBanner = '';
      try {
        const payload = {
          title: this.taskForm.title,
          description: this.taskForm.description,
          status: this.taskForm.status,
          due_date: this.taskForm.due_date ? this.taskForm.due_date : null,
        };

        if (this.editingTaskId) {
          await window.taskApi.updateTask(this.editingTaskId, payload);
        } else {
          await window.taskApi.createTask(payload);
        }

        this.closeModal();
        await this.loadTasks();
      } catch (err) {
        if (err.details?.length) {
          for (const d of err.details) {
            this.fieldErrors[d.field] = d.message;
          }
        } else {
          this.errorBanner = err.message;
        }
      } finally {
        this.savingTask = false;
      }
    },

    async quickStatusChange(task, newStatus) {
      this.errorBanner = '';
      try {
        await window.taskApi.updateTask(task.id, { status: newStatus });
        await this.loadTasks();
      } catch (err) {
        this.errorBanner = err.message;
      }
    },

    async confirmDelete(taskId) {
      this.errorBanner = '';
      try {
        await window.taskApi.deleteTask(taskId);
        this.confirmDeleteId = null;
        await this.loadTasks();
      } catch (err) {
        this.errorBanner = err.message;
      }
    },

    isOverdue(task) {
      return Boolean(task.due_date && task.status !== 'done' && task.due_date < localTodayYyyyMmDd());
    },

    statusLabel(status) {
      if (status === 'in_progress') return 'In Progress';
      if (status === 'done') return 'Done';
      return 'To Do';
    },
  };
};
```

Create `public/styles.css`:
```css
:root {
  --bg: #f6f8fb;
  --surface: #ffffff;
  --border: #dfe5ee;
  --text: #142033;
  --muted: #5a677d;
  --primary: #2563eb;
  --primary-hover: #1d4ed8;
  --danger: #dc2626;
  --danger-bg: #fef2f2;
  --warn: #b45309;
  --warn-bg: #fffbeb;
  --success: #15803d;
  --success-bg: #f0fdf4;
  --radius: 10px;
  --shadow: 0 4px 16px rgba(15, 23, 42, 0.06);
}

* {
  box-sizing: border-box;
}

[x-cloak] {
  display: none !important;
}

body {
  margin: 0;
  font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
  background: var(--bg);
  color: var(--text);
  line-height: 1.5;
}

.container {
  max-width: 920px;
  margin: 0 auto;
  padding: 24px 16px 48px;
}

.card {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  box-shadow: var(--shadow);
  padding: 24px;
}

.auth-wrapper {
  max-width: 420px;
  margin: 56px auto;
}

.tabs {
  display: flex;
  gap: 8px;
  margin-bottom: 16px;
}

.tab-btn {
  flex: 1;
  padding: 8px 12px;
  border: 1px solid var(--border);
  background: var(--bg);
  color: var(--muted);
  border-radius: 8px;
  cursor: pointer;
  font-weight: 600;
}

.tab-btn.active {
  background: var(--primary);
  border-color: var(--primary);
  color: #fff;
}

.field {
  margin-bottom: 14px;
}

.field label {
  display: block;
  font-size: 0.875rem;
  font-weight: 600;
  margin-bottom: 4px;
}

input[type="text"],
input[type="email"],
input[type="password"],
input[type="date"],
input[type="search"],
textarea,
select {
  width: 100%;
  padding: 9px 11px;
  border: 1px solid var(--border);
  border-radius: 8px;
  font: inherit;
  background: #fff;
  color: var(--text);
}

input:focus,
textarea:focus,
select:focus,
button:focus-visible {
  outline: 2px solid var(--primary);
  outline-offset: 1px;
}

.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 9px 14px;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: #fff;
  color: var(--text);
  font: inherit;
  font-weight: 600;
  cursor: pointer;
}

.btn-primary {
  background: var(--primary);
  border-color: var(--primary);
  color: #fff;
}

.btn-primary:hover {
  background: var(--primary-hover);
}

.btn-danger {
  background: var(--danger);
  border-color: var(--danger);
  color: #fff;
}

.btn-sm {
  padding: 6px 10px;
  font-size: 0.85rem;
}

.btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.demo-box {
  margin-top: 20px;
  padding-top: 16px;
  border-top: 1px solid var(--border);
}

.demo-box p {
  margin: 0 0 10px;
  font-size: 0.85rem;
  color: var(--muted);
}

.demo-actions {
  display: flex;
  gap: 8px;
}

.topbar {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  margin-bottom: 20px;
}

.topbar h1 {
  margin: 0;
  font-size: 1.5rem;
}

.user-bar {
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 0.9rem;
  color: var(--muted);
}

.toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 18px;
}

.filter-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.pill {
  padding: 6px 12px;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: #fff;
  color: var(--muted);
  cursor: pointer;
  font-size: 0.85rem;
  font-weight: 600;
}

.pill.active {
  background: var(--primary);
  border-color: var(--primary);
  color: #fff;
}

.toolbar-right {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}

.toolbar-right input[type="search"] {
  width: 200px;
}

.toolbar-right select {
  width: auto;
}

.banner-error {
  display: flex;
  justify-content: space-between;
  align-items: center;
  background: var(--danger-bg);
  color: var(--danger);
  border: 1px solid #fecaca;
  border-radius: 8px;
  padding: 10px 14px;
  margin-bottom: 14px;
  font-size: 0.9rem;
}

.field-error {
  color: var(--danger);
  font-size: 0.82rem;
  margin-top: 4px;
}

.task-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.task-item {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 16px;
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 14px;
  align-items: flex-start;
}

.task-main {
  flex: 1 1 320px;
  min-width: 0;
}

.task-title {
  margin: 0 0 4px;
  font-size: 1.05rem;
  word-break: break-word;
}

.task-title.done {
  text-decoration: line-through;
  color: var(--muted);
}

.task-desc {
  margin: 0 0 10px;
  color: var(--muted);
  font-size: 0.92rem;
  white-space: pre-wrap;
  word-break: break-word;
}

.task-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  font-size: 0.82rem;
}

.badge {
  display: inline-block;
  padding: 2px 8px;
  border-radius: 999px;
  font-weight: 600;
}

.badge-todo {
  background: #eff6ff;
  color: #1d4ed8;
}

.badge-in_progress {
  background: var(--warn-bg);
  color: var(--warn);
}

.badge-done {
  background: var(--success-bg);
  color: var(--success);
}

.badge-overdue {
  background: var(--danger-bg);
  color: var(--danger);
}

.task-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}

.task-actions select {
  width: auto;
  padding: 6px 8px;
  font-size: 0.85rem;
}

.empty-state {
  text-align: center;
  padding: 40px 16px;
  color: var(--muted);
  background: var(--surface);
  border: 1px dashed var(--border);
  border-radius: var(--radius);
}

.modal-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(15, 23, 42, 0.45);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  z-index: 20;
}

.modal {
  width: 100%;
  max-width: 480px;
}

.modal-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 14px;
}

.modal-header h2 {
  margin: 0;
  font-size: 1.2rem;
}

.date-row {
  display: flex;
  gap: 8px;
  align-items: center;
}

.modal-footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 18px;
}
```

Create `public/index.html`:
```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Task Manager</title>
    <link rel="stylesheet" href="/styles.css" />
    <script src="/api.js" defer></script>
    <script src="/app.js" defer></script>
    <script src="/vendor/alpine.min.js" defer></script>
  </head>
  <body>
    <main class="container" x-data="taskApp()" x-init="init()" x-cloak>
      <!-- Signed-out Auth View -->
      <section class="auth-wrapper card" x-show="!user">
        <h1 style="margin-top: 0">Task Manager</h1>
        <div class="tabs">
          <button
            type="button"
            class="tab-btn"
            :class="{ active: authMode === 'login' }"
            @click="switchAuthMode('login')"
          >
            Sign In
          </button>
          <button
            type="button"
            class="tab-btn"
            :class="{ active: authMode === 'register' }"
            @click="switchAuthMode('register')"
          >
            Create Account
          </button>
        </div>

        <div class="banner-error" x-show="authError">
          <span x-text="authError"></span>
        </div>

        <form @submit.prevent="submitAuth()">
          <div class="field" x-show="authMode === 'register'">
            <label for="auth-name">Name</label>
            <input
              id="auth-name"
              type="text"
              x-model="authForm.name"
              :required="authMode === 'register'"
              autocomplete="name"
            />
          </div>
          <div class="field">
            <label for="auth-email">Email</label>
            <input
              id="auth-email"
              type="email"
              x-model="authForm.email"
              required
              autocomplete="email"
            />
          </div>
          <div class="field">
            <label for="auth-password">Password</label>
            <input
              id="auth-password"
              type="password"
              x-model="authForm.password"
              required
              :minlength="authMode === 'register' ? 8 : 1"
              autocomplete="current-password"
            />
          </div>
          <button class="btn btn-primary" style="width: 100%" type="submit" :disabled="authLoading">
            <span x-text="authLoading ? 'Please wait...' : (authMode === 'login' ? 'Sign In' : 'Create Account')"></span>
          </button>
        </form>

        <div class="demo-box">
          <p>Quick sign in with seeded demo accounts (password: <code>password123</code>):</p>
          <div class="demo-actions">
            <button type="button" class="btn btn-sm" style="flex: 1" @click="demoLogin('alice@example.com')">
              Demo: Alice
            </button>
            <button type="button" class="btn btn-sm" style="flex: 1" @click="demoLogin('bob@example.com')">
              Demo: Bob
            </button>
          </div>
        </div>
      </section>

      <!-- Signed-in Task Dashboard -->
      <section x-show="user">
        <header class="topbar">
          <h1>Task Manager</h1>
          <div class="user-bar">
            <span x-text="user ? `${user.name} (${user.email})` : ''"></span>
            <button type="button" class="btn btn-sm" @click="signOut()">Sign Out</button>
          </div>
        </header>

        <div class="banner-error" x-show="errorBanner">
          <span x-text="errorBanner"></span>
          <button type="button" class="btn btn-sm" @click="errorBanner = ''">Dismiss</button>
        </div>

        <div class="toolbar">
          <div class="filter-pills">
            <button type="button" class="pill" :class="{ active: filters.status === '' }" @click="setStatusFilter('')">
              All
            </button>
            <button type="button" class="pill" :class="{ active: filters.status === 'todo' }" @click="setStatusFilter('todo')">
              To Do
            </button>
            <button type="button" class="pill" :class="{ active: filters.status === 'in_progress' }" @click="setStatusFilter('in_progress')">
              In Progress
            </button>
            <button type="button" class="pill" :class="{ active: filters.status === 'done' }" @click="setStatusFilter('done')">
              Done
            </button>
          </div>

          <div class="toolbar-right">
            <input
              type="search"
              placeholder="Search tasks..."
              aria-label="Search tasks"
              x-model="filters.search"
              @input="onSearchInput()"
            />
            <select aria-label="Sort tasks" x-model="filters.sort" @change="loadTasks()">
              <option value="created_at_desc">Newest first</option>
              <option value="due_date_asc">Due date (soonest)</option>
              <option value="due_date_desc">Due date (latest)</option>
            </select>
            <button type="button" class="btn btn-primary" @click="openCreateModal()">+ New Task</button>
          </div>
        </div>

        <div class="empty-state" x-show="isLoading && tasks.length === 0">Loading tasks...</div>

        <div class="empty-state" x-show="!isLoading && tasks.length === 0">
          No tasks match the current filters. Click <strong>+ New Task</strong> to create one.
        </div>

        <div class="task-list" x-show="tasks.length > 0">
          <template x-for="task in tasks" :key="task.id">
            <article class="task-item">
              <div class="task-main">
                <h2 class="task-title" :class="{ done: task.status === 'done' }" x-text="task.title"></h2>
                <p class="task-desc" x-show="task.description" x-text="task.description"></p>
                <div class="task-meta">
                  <span class="badge" :class="`badge-${task.status}`" x-text="statusLabel(task.status)"></span>
                  <span x-show="task.due_date" x-text="`Due: ${task.due_date}`"></span>
                  <span class="badge badge-overdue" x-show="isOverdue(task)">Overdue</span>
                </div>
              </div>

              <div class="task-actions">
                <select
                  aria-label="Change task status"
                  :value="task.status"
                  @change="quickStatusChange(task, $event.target.value)"
                >
                  <option value="todo">To Do</option>
                  <option value="in_progress">In Progress</option>
                  <option value="done">Done</option>
                </select>
                <button type="button" class="btn btn-sm" @click="openEditModal(task)">Edit</button>
                <template x-if="confirmDeleteId !== task.id">
                  <button type="button" class="btn btn-sm" @click="confirmDeleteId = task.id">Delete</button>
                </template>
                <template x-if="confirmDeleteId === task.id">
                  <span style="display: inline-flex; gap: 6px">
                    <button type="button" class="btn btn-sm btn-danger" @click="confirmDelete(task.id)">Confirm</button>
                    <button type="button" class="btn btn-sm" @click="confirmDeleteId = null">Cancel</button>
                  </span>
                </template>
              </div>
            </article>
          </template>
        </div>
      </section>

      <!-- Create / Edit Modal -->
      <div class="modal-backdrop" x-show="isModalOpen" @keydown.escape.window="closeModal()">
        <div class="card modal" role="dialog" aria-modal="true">
          <div class="modal-header">
            <h2 x-text="editingTaskId ? 'Edit Task' : 'New Task'"></h2>
            <button type="button" class="btn btn-sm" @click="closeModal()">Close</button>
          </div>

          <form @submit.prevent="saveTask()">
            <div class="field">
              <label for="task-title">Title</label>
              <input id="task-title" type="text" x-model="taskForm.title" required maxlength="200" />
              <div class="field-error" x-show="fieldErrors.title" x-text="fieldErrors.title"></div>
            </div>

            <div class="field">
              <label for="task-desc">Description</label>
              <textarea id="task-desc" rows="3" x-model="taskForm.description" maxlength="2000"></textarea>
              <div class="field-error" x-show="fieldErrors.description" x-text="fieldErrors.description"></div>
            </div>

            <div class="field">
              <label for="task-status">Status</label>
              <select id="task-status" x-model="taskForm.status">
                <option value="todo">To Do</option>
                <option value="in_progress">In Progress</option>
                <option value="done">Done</option>
              </select>
              <div class="field-error" x-show="fieldErrors.status" x-text="fieldErrors.status"></div>
            </div>

            <div class="field">
              <label for="task-due-date">Due Date (optional)</label>
              <div class="date-row">
                <input id="task-due-date" type="date" x-model="taskForm.due_date" />
                <button
                  type="button"
                  class="btn btn-sm"
                  x-show="taskForm.due_date"
                  @click="taskForm.due_date = ''"
                >
                  Clear
                </button>
              </div>
              <div class="field-error" x-show="fieldErrors.due_date" x-text="fieldErrors.due_date"></div>
            </div>

            <div class="modal-footer">
              <button type="button" class="btn" @click="closeModal()">Cancel</button>
              <button type="submit" class="btn btn-primary" :disabled="savingTask">
                <span x-text="savingTask ? 'Saving...' : 'Save Task'"></span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </main>
  </body>
</html>
```

- [ ] **Step 4: Create `README.md`**

Create `README.md`:
```markdown
# Task Manager API + UI

A lightweight Task Management REST API and companion Alpine.js web UI built with **Node.js**, **TypeScript**, **Express 5**, **Zod**, and Node's built-in **`node:sqlite`**, structured using **Clean Architecture + Vertical Slices**.

## Requirements

- **Node.js `>= 22.5.0`** (uses built-in `node:sqlite`, zero native compilation required)

## Quick Start

```bash
npm install
npm run dev
```

Open **http://localhost:3000** in your browser.

### Seeded Demo Accounts (Development)

When `SEED_DEMO_DATA=true` (default in development), two accounts are seeded idempotently on startup:

- **Alice:** `alice@example.com` / `password123` (3 starter tasks)
- **Bob:** `bob@example.com` / `password123` (2 starter tasks)

Use both accounts to verify task CRUD and per-user ownership isolation.

## Scripts

| Command | Description |
|---|---|
| `npm run dev` | Start development server with watch mode (`tsx watch`) |
| `npm run build` | Compile TypeScript to `dist/` |
| `npm start` | Run compiled production build (`dist/index.js`) |
| `npm run typecheck` | Type-check without emitting files |
| `npm test` | Run unit and HTTP integration tests (Vitest + Supertest) |

## Environment Variables

| Variable | Default | Notes |
|---|---|---|
| `NODE_ENV` | `development` | `development`, `test`, or `production` |
| `PORT` | `3000` | HTTP listen port |
| `DB_PATH` | `./data/tasks.sqlite` | SQLite database file path (or `:memory:`) |
| `JWT_SECRET` | Dev fallback | Required (min 16 chars, non-default) when `NODE_ENV=production` |
| `JWT_EXPIRES_IN` | `24h` | JWT expiry duration |
| `SEED_DEMO_DATA` | `true` (`false` in `test`) | Idempotently seed demo users & tasks on startup |

## Architecture

- **`src/domain/`** — Pure entities (`User`, `Task`), domain invariants, and typed domain errors (zero framework imports).
- **`src/features/<area>/<use-case>/`** — Vertical slices (`*.use-case.ts`, `*.schema.ts`, `*.endpoint.ts`) for each operation.
- **`src/crosscut/`** — Narrow port interfaces (`ports/`), SQLite adapters (`persistence/`), scrypt + JWT (`security/`), system adapters (`system/`), and Express 5 middleware (`http/`).
- **`src/composition-root.ts`** — Sole wiring root connecting adapters, use cases, and endpoints.
- **`public/`** — Static Alpine.js UI (self-hosted at `/vendor/alpine.min.js`, zero build step).

## API Endpoints

| Method & Path | Auth | Description |
|---|---|---|
| `GET /api/health` | Public | Liveness check |
| `POST /api/auth/register` | Public | Register user (`name`, `email`, `password`) |
| `POST /api/auth/login` | Public | Login (`email`, `password`) → `{ token, user }` |
| `GET /api/auth/me` | Bearer JWT | Get authenticated user |
| `GET /api/tasks` | Bearer JWT | List user's tasks (`status`, `search`, `sort`, `limit`, `offset`) |
| `POST /api/tasks` | Bearer JWT | Create task (`title`, `description?`, `status?`, `due_date?`) |
| `GET /api/tasks/:id` | Bearer JWT | Fetch owned task |
| `PUT /api/tasks/:id` | Bearer JWT | Replace owned task (`title`, `description`, `status`, `due_date`) |
| `PATCH /api/tasks/:id` | Bearer JWT | Partially update owned task (min 1 field) |
| `DELETE /api/tasks/:id` | Bearer JWT | Delete owned task (`204`) |
```

- [ ] **Step 5: Run full verification suite (`npm test`, `npm run typecheck`, `npm run build`)**

Run: `npm test`
Expected: PASS — all unit and integration tests (including `static-ui.integration.test.ts`) pass.

Run: `npm run typecheck`
Expected: PASS.

Run: `npm run build`
Expected: PASS.

- [ ] **Step 6: Commit**

Run:
```powershell
git add public/ README.md tests/integration/static-ui.integration.test.ts
git commit -m "feat(ui): add Alpine.js task manager frontend, static serving tests, and README"
```
