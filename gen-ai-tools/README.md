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
| `SEED_DEMO_DATA` | `true` (`false` in `test` and `production`) | Idempotently seed demo users & tasks on startup |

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
