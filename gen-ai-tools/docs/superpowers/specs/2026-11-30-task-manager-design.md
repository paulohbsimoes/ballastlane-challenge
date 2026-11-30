# Task Management System — Design Specification

**Date:** 2026-11-30  
**Status:** Draft for Review  
**Source Requirements:** `initial-requirements.md`

---

## 1. Overview & Goals

Build a lightweight, production-minded Task Management RESTful API and companion web UI using **Node.js + TypeScript**, **Express 5**, **Zod**, **Node's built-in `node:sqlite`**, and a zero-build **Alpine.js** static frontend.

### Functional Scope
- **Task CRUD:** Create, read (single & filtered list), update (`PUT` full replacement and `PATCH` partial update), and delete tasks.
- **Task Fields:** `title`, `description`, `status` (`todo` | `in_progress` | `done`), `due_date` (`YYYY-MM-DD` or `null`), plus system metadata (`id`, `user_id`, `created_at`, `updated_at`).
- **User Association & Authentication:** Basic `User` model with registration, login, JWT Bearer authentication, seeded demo users for local development, and strict per-user task ownership enforcement.
- **Frontend UI:** Lightweight Alpine.js single-page UI served directly by Express with zero frontend build step, consuming the JSON REST API.
- **Documentation:** Standard `README.md` covering setup, environment variables, scripts, demo credentials, and API usage.

### Explicitly Out of Scope
- GenAI challenge narrative write-up (working application + standard README only).
- Multi-user task sharing, roles/RBAC, email verification, password reset, refresh token rotation, or external database containers.

---

## 2. Architecture: Clean Architecture + Vertical Slices

The backend combines **Clean Architecture** (strict inward Dependency Rule) with **Vertical Slices** (one self-contained folder per use case).

### Dependency Rule
Source code dependencies point strictly inward:

```text
index.ts / composition-root.ts
  ├── features/<area>/<use-case>/*.endpoint.ts   (HTTP adapter)
  ├── crosscut/http/*                            (Express framework setup & middleware)
  ├── crosscut/persistence/*                     (SQLite adapters)
  └── crosscut/security/*                        (scrypt & JWT adapters)
         │
         ▼
  features/<area>/<use-case>/*.use-case.ts       (Application business rules)
         │
         ▼
  domain/* & crosscut/ports/*                    (Enterprise entities, domain errors, port interfaces)
```

**Architectural invariants:**
1. `src/domain/` has **zero** third-party or Node framework imports (`express`, `zod`, `node:sqlite`, `jsonwebtoken`).
2. `*.use-case.ts` files accept plain Input DTOs, return plain Output DTOs, throw typed `DomainError` subclasses, and depend **only** on `src/domain/` and port interfaces in `src/crosscut/ports/`.
3. Express (`req`, `res`, HTTP status codes) exists **only** in `src/crosscut/http/` and each slice's thin `*.endpoint.ts`.
4. SQLite (`node:sqlite`) exists **only** in `src/crosscut/persistence/`.
5. `src/composition-root.ts` is the sole composition root that constructs concrete adapters and wires them into use cases and HTTP routes.

### Project Directory Layout

```text
gen-ai-tools/
├── public/                                      # Static Alpine.js UI (served by Express)
│   ├── index.html
│   ├── api.js                                   # Thin fetch wrapper + auth/error normalization
│   ├── app.js                                   # Alpine.js component state & actions
│   └── styles.css                               # Responsive vanilla CSS
├── src/
│   ├── domain/
│   │   ├── errors.ts                            # DomainError, DomainValidationError, UnauthorizedError, NotFoundError, ConflictError
│   │   ├── user.ts                              # User entity, PublicUser projection, normalizeEmail()
│   │   └── task.ts                              # Task entity, TaskStatus, isValidCalendarDate(), Task domain factories/updaters
│   ├── features/
│   │   ├── auth/
│   │   │   ├── register-user/
│   │   │   │   ├── register-user.use-case.ts
│   │   │   │   ├── register-user.schema.ts
│   │   │   │   └── register-user.endpoint.ts
│   │   │   ├── login-user/
│   │   │   │   ├── login-user.use-case.ts
│   │   │   │   ├── login-user.schema.ts
│   │   │   │   └── login-user.endpoint.ts
│   │   │   └── get-current-user/
│   │   │       ├── get-current-user.use-case.ts
│   │   │       └── get-current-user.endpoint.ts
│   │   └── tasks/
│   │       ├── create-task/
│   │       │   ├── create-task.use-case.ts
│   │       │   ├── create-task.schema.ts
│   │       │   └── create-task.endpoint.ts
│   │       ├── list-tasks/
│   │       │   ├── list-tasks.use-case.ts
│   │       │   ├── list-tasks.schema.ts
│   │       │   └── list-tasks.endpoint.ts
│   │       ├── get-task/
│   │       │   ├── get-task.use-case.ts
│   │       │   ├── get-task.schema.ts
│   │       │   └── get-task.endpoint.ts
│   │       ├── update-task/
│   │       │   ├── update-task.use-case.ts
│   │       │   ├── update-task.schema.ts        # putTaskSchema & patchTaskSchema + taskIdParamSchema
│   │       │   └── update-task.endpoint.ts      # Registers PUT and PATCH routes
│   │       └── delete-task/
│   │           ├── delete-task.use-case.ts
│   │           ├── delete-task.schema.ts
│   │           └── delete-task.endpoint.ts
│   ├── crosscut/
│   │   ├── config.ts                            # Env loading & validation
│   │   ├── ports/
│   │   │   ├── user-repository.port.ts
│   │   │   ├── task-repository.port.ts
│   │   │   ├── security.port.ts                 # PasswordHasher, TokenService
│   │   │   └── system.port.ts                   # Clock, IdGenerator
│   │   ├── persistence/
│   │   │   ├── database.ts                      # Opens DatabaseSync, applies pragmas & schema DDL
│   │   │   ├── seed.ts                          # Idempotent demo user & sample task seeding
│   │   │   ├── sqlite-user.repository.ts
│   │   │   └── sqlite-task.repository.ts
│   │   ├── security/
│   │   │   ├── scrypt-password-hasher.ts
│   │   │   └── jwt-token-service.ts
│   │   ├── system/
│   │   │   ├── system-clock.ts
│   │   │   └── uuid-generator.ts
│   │   └── http/
│   │       ├── create-http-app.ts               # Express 5, helmet, json parser, /vendor/alpine.min.js, static public/
│   │       ├── auth.middleware.ts               # Bearer JWT verification via TokenService port
│   │       ├── validate.middleware.ts           # Zod validation helpers for body/query/params
│   │       └── error-handler.ts                 # DomainError / ZodError / SyntaxError -> standard JSON envelope
│   ├── composition-root.ts                      # createApp(options) factory wiring all adapters & slices
│   └── index.ts                                 # Process entrypoint
├── tests/
│   ├── unit/
│   │   ├── domain/
│   │   ├── auth/
│   │   └── tasks/
│   └── integration/
│       ├── health.integration.test.ts
│       ├── auth.integration.test.ts
│       └── tasks.integration.test.ts
├── docs/
├── package.json
├── tsconfig.json
└── README.md
```

---

## 3. Domain Model & Port Interfaces

### Domain Entities (`src/domain/`)

- **`User`**
  - `id: string` (UUID v4)
  - `name: string` (trimmed, 1–100 chars)
  - `email: string` (trimmed, lowercase)
  - `passwordHash: string`
  - `createdAt: string` (ISO-8601 UTC timestamp)
  - `toPublicUser(user): { id, name, email, created_at }` (never exposes `passwordHash`).

- **`Task`**
  - `id: string` (UUID v4)
  - `userId: string`
  - `title: string` (trimmed, 1–200 chars)
  - `description: string` (0–2,000 chars, default `""`)
  - `status: TaskStatus` (`'todo' | 'in_progress' | 'done'`, default `'todo'`)
  - `dueDate: string | null` (ISO-8601 calendar date `YYYY-MM-DD` or `null`)
  - `createdAt: string` (ISO-8601 UTC timestamp)
  - `updatedAt: string` (ISO-8601 UTC timestamp)
  - `toTaskDto(task)` serializes snake_case API fields: `{ id, user_id, title, description, status, due_date, created_at, updated_at }`.

- **Calendar Date Invariant (`isValidCalendarDate`)**
  - Matches `/^\d{4}-\d{2}-\d{2}$/` AND verifies round-trip UTC date components (`Date.UTC(year, month - 1, day)`) so impossible dates such as `2026-02-30` or `2026-13-01` are rejected.

- **Domain Errors (`src/domain/errors.ts`)**
  - `DomainError` (base class with `code` and `message`)
  - `DomainValidationError` (`details?: Array<{ field: string; message: string }>`)
  - `UnauthorizedError`
  - `NotFoundError`
  - `ConflictError`

### Port Interfaces (`src/crosscut/ports/`)

Each use case imports only the narrow port(s) it requires:

- **`UserRepository`**
  - `findByEmail(email: string): User | null`
  - `findById(id: string): User | null`
  - `create(user: User): void`

- **`TaskRepository`**
  - `create(task: Task): void`
  - `findByIdForUser(taskId: string, userId: string): Task | null`
  - `listForUser(params: ListTasksQuery): { items: Task[]; total: number }`
  - `updateForUser(task: Task): boolean`
  - `deleteForUser(taskId: string, userId: string): boolean`

- **`PasswordHasher`**
  - `hash(plainText: string): Promise<string>`
  - `verify(plainText: string, storedHash: string): Promise<boolean>`

- **`TokenService`**
  - `sign(payload: { userId: string; email: string }): string`
  - `verify(token: string): { userId: string; email: string } | null`

- **`Clock` & `IdGenerator`**
  - `Clock.nowIso(): string`
  - `IdGenerator.next(): string`

---

## 4. Persistence (`src/crosscut/persistence/`)

- **Engine:** Node.js built-in `node:sqlite` (`DatabaseSync`), requiring Node `>= 22.5.0` (verified on local `v26.4.0`). Zero native C++ build dependencies.
- **Pragmas:**
  - `PRAGMA foreign_keys = ON;` (always)
  - `PRAGMA journal_mode = WAL;` (for file-backed databases, skipped for `:memory:`)
- **Schema DDL (applied idempotently on startup via `CREATE TABLE IF NOT EXISTS`):**

```sql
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
```

- **Query Rules:**
  - All SQL uses parameterized prepared statements (no string interpolation of user input).
  - `SqliteUserRepository.create()` catches SQLite `UNIQUE` constraint violations on `users.email` and throws `ConflictError` (handling concurrent duplicate registration cleanly as `409`).
  - `search` filter trims whitespace (blank strings are ignored), escapes SQLite `LIKE` wildcards (`%`, `_`, `\`) using `ESCAPE '\'`, and matches `title` or `description` case-insensitively (`LOWER(title) LIKE LOWER(?) ESCAPE '\' OR LOWER(description) LIKE LOWER(?) ESCAPE '\'`).
  - **Sort options (`GET /api/tasks`):**
    - `created_at_desc` *(default)*: `ORDER BY created_at DESC, id DESC`
    - `due_date_asc`: `ORDER BY (due_date IS NULL) ASC, due_date ASC, created_at DESC` (tasks without due dates always sort last)
    - `due_date_desc`: `ORDER BY (due_date IS NULL) ASC, due_date DESC, created_at DESC` (tasks without due dates always sort last)
- **Seeding (`seed.ts`):**
  - Runs idempotently on startup when `SEED_DEMO_DATA=true` (default `true` in development, `false` when `NODE_ENV=test` or `NODE_ENV=production`).
  - Seeds two demo accounts if they do not already exist:
    - `alice@example.com` / `password123` (3 starter tasks across `todo`, `in_progress`, `done`, including one overdue and one upcoming due date)
    - `bob@example.com` / `password123` (2 starter tasks)

---

## 5. REST API Contract

All JSON request bodies require `Content-Type: application/json` (limit `16kb`). All protected endpoints require `Authorization: Bearer <token>`.

### Endpoints

| Method & Path | Auth | Request Input | Success Response |
|---|---|---|---|
| `GET /api/health` | Public | — | `200` `{ "status": "ok" }` |
| `POST /api/auth/register` | Public | `{ name, email, password }` | `201` `{ "token": "...", "user": PublicUser }` |
| `POST /api/auth/login` | Public | `{ email, password }` | `200` `{ "token": "...", "user": PublicUser }` |
| `GET /api/auth/me` | Bearer | — | `200` `{ "user": PublicUser }` |
| `GET /api/tasks` | Bearer | Query: `status?`, `search?`, `sort?`, `limit?`, `offset?` | `200` `{ "data": TaskDto[], "meta": { "total": number, "limit": number, "offset": number } }` |
| `POST /api/tasks` | Bearer | `{ title, description?, status?, due_date? }` | `201` `{ "data": TaskDto }` |
| `GET /api/tasks/:id` | Bearer | Param: `id` (UUID) | `200` `{ "data": TaskDto }` |
| `PUT /api/tasks/:id` | Bearer | Param: `id`; Body: `{ title, description, status, due_date }` | `200` `{ "data": TaskDto }` |
| `PATCH /api/tasks/:id` | Bearer | Param: `id`; Body: partial `{ title?, description?, status?, due_date? }` (min 1 field) | `200` `{ "data": TaskDto }` |
| `DELETE /api/tasks/:id` | Bearer | Param: `id` (UUID) | `204` (empty body) |

### Input Validation Rules (Zod in each slice's `*.schema.ts`)

- **Register:**
  - `name`: string, trimmed, length 1–100.
  - `email`: string, valid email format, trimmed & lowercased, max 254 chars.
  - `password`: string, length 8–128 chars.
- **Login:**
  - `email`: string, valid email format, trimmed & lowercased.
  - `password`: string, length 1–128 chars.
- **Create Task (`POST /api/tasks`):**
  - `title`: string, trimmed, length 1–200 (required).
  - `description`: string, max 2,000 chars (optional, defaults to `""`).
  - `status`: `'todo' | 'in_progress' | 'done'` (optional, defaults to `'todo'`).
  - `due_date`: valid `YYYY-MM-DD` calendar date or `null` (optional, defaults to `null`).
- **Replace Task (`PUT /api/tasks/:id`):**
  - Requires all four mutable fields: `title`, `description`, `status`, `due_date` (`string | null`).
- **Partial Update (`PATCH /api/tasks/:id`):**
  - Accepts any subset of `{ title, description, status, due_date }`; rejects empty `{}` with `400 VALIDATION_ERROR` (enforced both in `patchTaskSchema` and in `UpdateTaskUseCase` as a domain/use-case invariant).
  - Setting `due_date: null` explicitly clears the due date.
- **List Tasks Query (`GET /api/tasks`):**
  - `status`: optional `'todo' | 'in_progress' | 'done'`.
  - `search`: optional string, trimmed, max 100 chars.
  - `sort`: optional `'created_at_desc' | 'due_date_asc' | 'due_date_desc'` (default `'created_at_desc'`).
  - `limit`: coerced integer 1–100 (default `50`).
  - `offset`: coerced integer ≥ 0 (default `0`).
- **Path `:id` Param:**
  - Valid UUID string; malformed IDs return `400 VALIDATION_ERROR`.

### Auth & Security Rules
- **Password Hashing:** `crypto.scrypt` with random 16-byte salt (`saltHex:derivedKeyHex`, key length 64 bytes) and `crypto.timingSafeEqual` during verification.
- **JWT:** HS256 signed via `jsonwebtoken` with claims `{ sub: user.id, email }` and configurable expiry (`JWT_EXPIRES_IN`, default `'24h'`).
- **Per-User Ownership (Anti-IDOR):** Every task read, update, and delete is scoped to `user_id = req.user.userId`. Non-existent tasks and tasks owned by another user both return `404 NOT_FOUND` so task IDs cannot be enumerated.
- **Login Anti-Enumeration:** Unknown email and wrong password both return `401 UNAUTHORIZED` with the identical message `"Invalid email or password"`.
- **Deleted-User Token Safety:** `auth.middleware.ts` verifies the JWT via `TokenService` and confirms the user still exists via `UserRepository.findById(userId)`, returning `401 UNAUTHORIZED` if the account no longer exists (preventing stale-token foreign-key errors on mutations).

### Error Envelope & Status Mapping (`src/crosscut/http/error-handler.ts`)

Every API error returns:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Request validation failed",
    "details": [
      { "field": "due_date", "message": "Must be a valid YYYY-MM-DD calendar date" }
    ]
  }
}
```

| Condition | HTTP Status | Error Code |
|---|---|---|
| Zod validation failure or `DomainValidationError` | `400` | `VALIDATION_ERROR` |
| Malformed JSON body (`SyntaxError` from body parser) | `400` | `INVALID_JSON` |
| Missing/malformed/expired Bearer token or bad credentials (`UnauthorizedError`) | `401` | `UNAUTHORIZED` |
| Missing/non-owned task (`NotFoundError`) or unknown `/api/*` route | `404` | `NOT_FOUND` |
| Duplicate email on register (`ConflictError`) | `409` | `CONFLICT` |
| Unhandled unexpected error | `500` | `INTERNAL_ERROR` |

Unexpected `500` errors log details server-side and return only a generic message to clients (no stack trace leaks).

---

## 6. Configuration (`src/crosscut/config.ts`)

| Variable | Default (Dev) | Behavior |
|---|---|---|
| `NODE_ENV` | `development` | `development`, `test`, or `production` |
| `PORT` | `3000` | HTTP server port |
| `DB_PATH` | `./data/tasks.sqlite` | SQLite file path (parent directory created automatically) or `:memory:` |
| `JWT_SECRET` | `'dev-only-change-me-in-production'` | Logs startup warning if default is used; **throws on startup if unset, shorter than 16 chars, or equal to the dev default when `NODE_ENV=production`** |
| `JWT_EXPIRES_IN` | `24h` | JWT expiry duration |
| `SEED_DEMO_DATA` | `true` (`false` in `test` and `production`) | Controls idempotent demo seeding on startup |

---

## 7. Alpine.js Frontend (`public/`)

### Serving & Security
- Express serves `public/` via `express.static(...)` at `/`.
- Alpine.js is served locally from `node_modules/alpinejs/dist/cdn.min.js` mounted at `/vendor/alpine.min.js` (zero external CDN requests, works offline).
- `helmet` configures Content Security Policy with `default-src 'self'`, `script-src 'self' 'unsafe-eval'` (required for standard Alpine expression evaluation), and `style-src 'self' 'unsafe-inline'`.
- Unknown `/api/*` paths return JSON `404 NOT_FOUND`; non-API GET requests fall back to `public/index.html`.

### Client Architecture
- **`public/api.js`**: Exports `window.taskApi` wrapping `fetch()`. Automatically attaches `Authorization: Bearer <token>` from `localStorage`, parses JSON responses (`204` handled as `null`), clears stored token and emits an auth-expired callback on `401`, and throws normalized errors `{ status, code, message, details }`.
- **`public/app.js`**: Registers `window.taskApp()` Alpine component state:
  - **Auth state:** `user`, `authMode` (`'login' | 'register'`), auth form fields, loading & error state, quick-login helpers for seeded demo users (`Alice` and `Bob`).
  - **Task state:** `tasks`, `total`, `filters` (`status`, `search`, `sort`), `isLoading`, `errorBanner`, modal state (`isModalOpen`, `editingTaskId`, `form`, `fieldErrors`), and inline delete confirmation (`confirmDeleteId`).
- **`public/index.html` & `public/styles.css`**:
  - Uses `x-cloak` to prevent unstyled template flashes.
  - **Signed-out view:** Centered auth card with Login / Register switcher, validation errors, and one-click demo buttons ("Sign in as Alice" / "Sign in as Bob").
  - **Signed-in view:**
    - Header with app title, signed-in user badge (`name` + `email`), and Sign Out button.
    - Filter bar: Status tabs (`All`, `To Do`, `In Progress`, `Done`), debounced search input (250ms), sort dropdown (`Newest`, `Due date ↑`, `Due date ↓`), and `+ New Task` button.
    - Task list: Displays title, description, quick status `<select>` calling `PATCH /api/tasks/:id`, formatted due date with an **Overdue** badge when `due_date < localTodayYyyyMmDd` and `status !== 'done'` (comparing `YYYY-MM-DD` strings in local time to avoid UTC timezone off-by-one errors), plus Edit and Delete (with inline Confirm / Cancel).
    - Create / Edit modal: Title, description, status, date picker with a "Clear date" action (sends `due_date: null`), Save/Cancel actions, and per-field error messages mapped from `error.details`.

---

## 8. Testing Strategy & Verification

- **Framework:** **Vitest** (TypeScript-native) + **Supertest** (in-process HTTP integration tests).
- **npm Scripts:**
  - `npm run dev` — Run `src/index.ts` in watch mode via `tsx watch`.
  - `npm run build` — Compile TypeScript with `tsc` into `dist/`.
  - `npm start` — Run compiled `dist/index.js`.
  - `npm run typecheck` — `tsc --noEmit`.
  - `npm test` — Run all unit and integration tests via `vitest run`.

### Test Coverage Matrix
1. **Unit Tests (`tests/unit/` — zero DB, zero Express):**
   - Domain rules: `isValidCalendarDate` (valid dates, leap day `2024-02-29`, non-leap `2026-02-29`, impossible `2026-02-30`, bad format), `normalizeEmail`, `Task` creation & update invariants.
   - Auth use cases (`register-user`, `login-user`, `get-current-user`) with fake ports: duplicate email throws `ConflictError`, invalid credentials throw `UnauthorizedError`, valid login returns token + public user.
   - Task use cases (`create-task`, `list-tasks`, `get-task`, `update-task`, `delete-task`) with fake ports: defaults, ownership miss throws `NotFoundError`, clearing `dueDate` to `null`.
2. **Integration Tests (`tests/integration/` — real Express + `:memory:` SQLite via `composition-root.ts`):**
   - Health endpoint (`GET /api/health` → `200`).
   - Auth flows: register (`201`), duplicate email case-insensitively (`409`), login (`200`), wrong password & unknown email (`401` with identical message), `/api/auth/me` with valid/missing/invalid/expired JWT (`200`/`401`).
   - Task CRUD: create with minimal defaults & full payload (`201`), list filtered by `status`, `search` (including `%` literal), `sort` (`due_date_asc` / `due_date_desc` with nulls last), `limit`/`offset` pagination, get single task (`200`), `PUT` full replace (`200`), `PATCH` partial update & clearing `due_date: null` (`200`), `DELETE` (`204`, followed by `404`).
   - Cross-user isolation: User B receives `404` on `GET`, `PUT`, `PATCH`, and `DELETE` against User A's task ID, and User B's `GET /api/tasks` never includes User A's tasks.
   - Edge cases: malformed JSON (`400 INVALID_JSON`), invalid UUID path param (`400 VALIDATION_ERROR`), impossible `due_date` (`400`), empty `PATCH {}` (`400`), unknown `/api/nonexistent` (`404 NOT_FOUND`), static UI (`GET /` serves HTML, `GET /vendor/alpine.min.js` serves JS).
