# Easy Local Run & Evaluator Onboarding Design

**Date:** 2026-11-30  
**Status:** Draft for user review  
**Scope:** Make the full-stack Ballastlane Movie Watchlist challenge effortless to run, explore, and verify for company evaluators via a cross-platform one-command local runner (`npm start`), idempotent auto-seeding of demo data, an optional Docker Compose setup, and an evaluator-first `README.md`.

---

## 1. Goals & Requirements

Today, running the project locally requires opening three separate terminals, manually generating and copying a 32-byte base64 JWT signing key, exporting roughly ten PowerShell-specific environment variables, starting two .NET APIs, running a Windows-only seed script, and launching Vite.

This work replaces that friction with a zero-configuration first run while keeping runtime prerequisites minimal:

- **Minimal primary prerequisites**: Evaluators only need **.NET 10 SDK** and **Node.js 20+** — Docker is strictly optional.
- **One-command cross-platform startup**: Running `npm start` from the repository root works identically on Windows, macOS, and Linux, without PowerShell execution-policy hurdles or external npm dependencies.
- **Immediate visual result (auto-seeded demo data)**: On startup, the runner idempotently seeds a demo account (`demo@ballastlane.local` / `DemoPassphrase123!`) and five curated watchlist entries so an evaluator sees a populated watchlist right away, while still being able to register fresh accounts.
- **Optional OMDb integration**: Everything works out-of-the-box without an OMDb API key (demo entries, watchlist CRUD, manual add/edit/delete). Setting `OMDB_API_KEY` in a root `.env` unlocks live catalog search and poster/metadata auto-fill.
- **Optional Docker Compose path**: Evaluators who prefer containers can run `docker compose up --build` and get the exact same URL (`http://localhost:5173`), demo credentials, and pre-seeded watchlist.
- **One-command full verification**: `npm run verify` runs the entire backend test suite, frontend checks/tests/build, and script unit tests.
- **Zero backend C# churn**: Keep `services/Auth` and `services/MovieWatchlist` application/domain/API code untouched; all orchestration and seeding call the real HTTP contracts.

### Non-goals (deliberate boundaries)

- No changes to backend domain logic, API routes, or database schemas.
- No hardcoded real OMDb API keys or committed `.env` secrets.
- No third-party npm orchestrator packages (such as `concurrently` or `dotenv`) in the root workspace — use built-in Node.js APIs only.
- No hosted cloud deployment pipeline.

---

## 2. Configuration & Environment Model

### 2.1 Root `.env.example`

Add a committed `.env.example` at the repository root (already allowlisted by `.gitignore` via `!.env.example`):

| Variable | Default | Purpose |
| --- | --- | --- |
| `OMDB_API_KEY` | *(empty)* | Optional OMDb API key for live `GET /api/movies/search`, `GET /api/movies/cover`, and poster enrichment. |
| `JWT_SIGNING_KEY_BASE64` | *(auto-generated per run in `npm start`)* | Optional 32+ byte base64 HMAC signing key shared by `AuthApi` and `MovieWatchlistApi`. Set if you want tokens to survive restarts. |
| `AUTH_PORT` | `5101` | Local HTTP port for `AuthApi`. |
| `WATCHLIST_PORT` | `5269` | Local HTTP port for `MovieWatchlistApi`. |
| `FRONTEND_PORT` | `5173` | Local HTTP port for the web app (Vite dev server locally, Nginx in Docker). |
| `DEMO_EMAIL` | `demo@ballastlane.local` | Auto-seeded demo account email. |
| `DEMO_PASSWORD` | `DemoPassphrase123!` | Auto-seeded demo account password. |
| `AUTO_SEED` | `true` | Set to `false` to skip automatic demo seeding on `npm start`. |

### 2.2 Configuration Precedence & Database Paths

- **Precedence**: Existing process environment variables take precedence over values in the optional root `.env` file, which take precedence over built-in defaults.
- **JWT signing key**:
  - In `npm start`: if `JWT_SIGNING_KEY_BASE64` is unset or empty, generate a cryptographically random 32-byte base64 key in memory (`crypto.randomBytes(32).toString('base64')`) and inject it into both `AuthApi` and `MovieWatchlistApi` as `Auth__Jwt__SigningKeyBase64`.
  - In `docker-compose.yml`: use `${JWT_SIGNING_KEY_BASE64:-<local-demo-32-byte-base64-fallback>}` with an explicit comment and README note that the fallback is for local evaluation only.
- **SQLite isolation**:
  - Local native runs resolve absolute paths at the repository root (`ballastlane.db` for `AuthApi`, `movie-watchlist.db` for `MovieWatchlistApi`, both already gitignored).
  - Docker Compose mounts two separate named volumes (`auth-data:/data` and `watchlist-data:/data`) so the databases remain strictly isolated as enforced by `MovieWatchlist`'s startup schema check.

---

## 3. Root Workspace & Cross-Platform Node Scripts

### 3.1 Root `package.json`

Add a minimal, zero-dependency root `package.json` (`"private": true`, `"type": "module"`, `"engines": { "node": ">=20.0.0" }`):

```json
{
  "name": "ballastlane-challenge",
  "private": true,
  "type": "module",
  "engines": {
    "node": ">=20.0.0"
  },
  "scripts": {
    "start": "node scripts/start.mjs",
    "seed": "node scripts/seed-demo.mjs",
    "test:scripts": "node --test scripts/*.test.mjs",
    "verify": "node scripts/verify.mjs"
  }
}
```

### 3.2 Module Boundaries (`scripts/`)

Each script has one clear responsibility and exports testable functions where appropriate:

1. **`scripts/lib/env.mjs`**
   - `parseEnvContent(content)`: pure parser supporting `KEY=VALUE`, comments (`#`), blank lines, optional `export ` prefix, and single/double-quoted values.
   - `loadDotEnv(filePath, targetEnv)`: reads optional `.env` file if present and populates keys missing from `targetEnv`.
   - `resolveRuntimeConfig(repoRoot, env)`: builds the normalized config object (ports, URLs, absolute SQLite DB paths, JWT issuer/audience/key, optional OMDb key, demo credentials, `autoSeed`).
2. **`scripts/seed-demo.mjs`**
   - Exports `DEMO_MOVIES`, `waitForApiReady(url, options)`, and `seedDemo(options)`, plus runs as a CLI when invoked directly (`--wait`, `--auth-url`, `--watchlist-url`).
   - Readiness check (`--wait`): polls `GET <authUrl>/api/auth/me` and `GET <watchlistUrl>/api/watchlist` until both return any HTTP response with `status < 500` (normally `401 Unauthorized`), failing with a clear timeout message after 60 seconds.
   - Idempotent seeding against the live HTTP APIs:
     1. `POST /api/auth/register` (`201` created or `409` already exists both succeed).
     2. `POST /api/auth/login` to obtain the bearer JWT (token is never logged).
     3. `GET /api/watchlist` to inspect existing entries.
     4. Adds any missing movie from the 5-movie demo set (matched by `imdbId` when present, or `imdbId === null && title === movie.title` for manual entries):
        - *The Matrix* (`tt0133093`, 1999, `Lana Wachowski, Lilly Wachowski`, `watched`)
        - *Inception* (`tt1375666`, 2010, `Christopher Nolan`, `watched`)
        - *Interstellar* (`tt0816692`, 2014, `Christopher Nolan`, `planned`)
        - *Arrival* (manual, 2016, `Denis Villeneuve`, `planned`)
        - *Spirited Away* (manual, 2001, `Hayao Miyazaki`, `watched`)
        - Including `year` and `director` on all five ensures rich display without an OMDb key, while leaving `posterUrl` unset on creation still allows `AddWatchlistEntryUseCase` to fetch posters automatically when `OMDB_API_KEY` is configured.
     5. Updates any entry whose `status` differs via `PUT /api/watchlist/{id}` while preserving its `title`, `year`, `director`, and `posterUrl`.
   - Keeps `scripts/seed-demo.ps1` intact for backwards compatibility (updating its directors to stay aligned).
3. **`scripts/start.mjs`**
   - **Pre-flight checks**:
     - Verifies `dotnet --version` succeeds and reports major version `>= 10`.
     - Verifies Node.js major version `>= 20`.
     - Checks TCP availability on `AUTH_PORT`, `WATCHLIST_PORT`, and `FRONTEND_PORT` before starting any child process, failing fast with an actionable message if a port is already in use.
     - Automatically runs `npm --prefix frontend install` if `frontend/node_modules` is missing.
   - **Single backend build**: Runs `dotnet build services/Ballastlane.slnx` once before spawning both .NET APIs with `--no-build --no-launch-profile` to avoid parallel MSBuild lock contention and noisy startup output.
   - **Concurrent service launch**:
     - `AuthApi` on `http://localhost:<AUTH_PORT>` (`ASPNETCORE_ENVIRONMENT=Development`, `ConnectionStrings__AppDb`, `Auth__Jwt__*`).
     - `MovieWatchlistApi` on `http://localhost:<WATCHLIST_PORT>` (`ASPNETCORE_ENVIRONMENT=Development`, `ConnectionStrings__AppDb`, `Auth__Jwt__*`, optional `Omdb__ApiKey`).
     - `frontend` via `npm --prefix frontend run dev -- --port <FRONTEND_PORT> --strictPort` with `VITE_DEV_AUTH_PROXY_TARGET` and `VITE_DEV_WATCHLIST_PROXY_TARGET` matching the resolved API URLs.
     - Streams stdout/stderr with clear prefixes (`[auth]`, `[watchlist]`, `[frontend]`).
   - **Readiness + Auto-seed + Ready Banner**:
     - Waits for `AuthApi`, `MovieWatchlistApi`, and `frontend` (`GET http://localhost:<FRONTEND_PORT>`) to respond.
     - Runs `seedDemo()` when `autoSeed` is true.
     - Prints a concise summary banner with:
       - App URL (`http://localhost:<FRONTEND_PORT>`)
       - Demo email & password
       - MovieWatchlist Swagger UI URL (`http://localhost:<WATCHLIST_PORT>/swagger`)
       - OMDb status (enabled vs. optional setup hint)
       - Shutdown hint (`Press Ctrl+C to stop all services.`)
   - **Graceful teardown & crash handling**:
     - Handles `SIGINT` and `SIGTERM` by terminating all child processes cleanly (using `taskkill /PID <pid> /T /F` on Windows so grandchild `dotnet`/`vite` processes never leak, and `SIGTERM` with timeout fallback on POSIX).
     - If any service exits unexpectedly, logs which service failed and tears down the remaining services with a non-zero exit code.
4. **`scripts/verify.mjs`**
   - Runs the complete verification pipeline sequentially with clear step headers and fails immediately on the first non-zero exit:
     1. `dotnet test services/Ballastlane.slnx` (builds and tests both .NET services)
     2. `npm run test:scripts` (unit tests for `scripts/`)
     3. `npm --prefix frontend install` (only if `frontend/node_modules` is missing)
     4. `npm --prefix frontend run typecheck`
     5. `npm --prefix frontend run lint`
     6. `npm --prefix frontend run test`
     7. `npm --prefix frontend run build`

---

## 4. Optional Docker Compose Architecture

Provide a clean, zero-configuration container option without affecting the native workflow:

- **`services/Auth/Dockerfile`**:
  - Build stage: `mcr.microsoft.com/dotnet/sdk:10.0`, restores `Ballastlane.Auth.Api.csproj` with cached `.csproj` layers, publishes Release output to `/app/publish`.
  - Runtime stage: `mcr.microsoft.com/dotnet/aspnet:10.0`, creates `/data` owned by `app:app`, switches to non-root `USER app`, exposes `8080`, `ENTRYPOINT ["dotnet", "Ballastlane.Auth.Api.dll"]`.
- **`services/MovieWatchlist/Dockerfile`**:
  - Same multi-stage `.NET 10` pattern, non-root `USER app`, writable `/data`, exposes `8080`, `ENTRYPOINT ["dotnet", "Ballastlane.MovieWatchlist.Api.dll"]`.
- **`frontend/Dockerfile` + `frontend/nginx.conf`**:
  - Built with repository root context (`.`) so the single root `.dockerignore` applies uniformly across all three services.
  - Build stage: `node:22-alpine`, copies `frontend/package*.json`, runs `npm ci`, copies `frontend/`, and runs `npm run build` with relative `/api/*` paths (no `VITE_*_API_URL` overrides).
  - Runtime stage: `nginx:alpine`, copies `dist/` to `/usr/share/nginx/html` and `frontend/nginx.conf` to `/etc/nginx/conf.d/default.conf`.
  - `nginx.conf` proxies `/api/auth` -> `http://auth:8080`, `/api/watchlist` -> `http://watchlist:8080`, `/api/movies` -> `http://watchlist:8080`, and serves `try_files $uri $uri/ /index.html;` for client-side routes.
- **Root `.dockerignore`**: Excludes `.git`, `node_modules`, `**/bin`, `**/obj`, `frontend/dist`, `frontend/coverage`, `*.db*`, `.env`, `.idea`, `.vs`.
- **Root `docker-compose.yml`**:
  - All three build services (`auth`, `watchlist`, `frontend`) use `context: .` with their respective `dockerfile` paths.
  - `auth`: builds `services/Auth/Dockerfile`, mounts `auth-data:/data`, exposes `${AUTH_PORT:-5101}:8080`.
  - `watchlist`: builds `services/MovieWatchlist/Dockerfile`, mounts `watchlist-data:/data`, exposes `${WATCHLIST_PORT:-5269}:8080`, sets `ASPNETCORE_ENVIRONMENT=Development` (so `/swagger` is available at `http://localhost:5269/swagger`), passes optional `OMDB_API_KEY`.
  - `frontend`: builds `frontend/Dockerfile`, depends on `auth` and `watchlist`, exposes `${FRONTEND_PORT:-5173}:80`.
  - `seed`: uses `node:22-alpine`, mounts `./scripts:/scripts:ro`, runs `node /scripts/seed-demo.mjs --wait` against `http://auth:8080` and `http://watchlist:8080`, exits cleanly (`restart: "no"`).

---

## 5. Evaluator-First `README.md`

Restructure `README.md` top-down for someone cloning the repository for the first time:

1. **Header & Overview**: One-paragraph summary of the full-stack architecture (Auth API + MovieWatchlist API + React SPA).
2. **Quick Start (Recommended — No Docker Required)**:
   - Prerequisites: `.NET 10 SDK` and `Node.js 20+`.
   - Single command: `npm start`
   - Open `http://localhost:5173` and sign in with `demo@ballastlane.local` / `DemoPassphrase123!` (or create a new account).
   - Optional OMDb setup: copy `.env.example` to `.env`, set `OMDB_API_KEY`, restart `npm start`.
3. **What to Try (2-Minute Reviewer Walkthrough)**:
   - Sign in with the auto-seeded demo account and browse the pre-populated watchlist.
   - Toggle `planned`/`watched`, edit title/year/director/poster URL inline, add a manual movie, or remove an entry.
   - Register a new account to verify per-user data isolation.
   - *(With `OMDB_API_KEY`)* Search the live OMDb catalog and test cover/metadata auto-fill.
   - Explore the MovieWatchlist Swagger UI at `http://localhost:5269/swagger`.
4. **Alternative: Run with Docker Compose** (optional plus):
   - `docker compose up --build` -> open `http://localhost:5173` (same demo credentials, auto-seeded).
5. **Run All Tests & Verification**:
   - `npm run verify` (plus individual `dotnet test` and `frontend` commands).
6. **Architecture, API Reference & Manual Setup**:
   - Preserve existing architectural explanation, project docs links, CORS, deployment topologies, and manual multi-terminal instructions.
   - Correct stale details in the current `README.md`:
     - Replace `Tailwind CSS v4` with `CSS Modules` (matching `frontend/package.json`).
     - Update the JWT expiration note from `15-minute` to the configurable `1-hour` default (`3600` seconds).
     - Document `GET /api/movies/cover` and optional `year`, `director`, and `posterUrl` metadata fields on watchlist endpoints.

---

## 6. Testing & Verification Plan

- **Unit tests for onboarding scripts (`scripts/env.test.mjs`, `scripts/seed-demo.test.mjs`)** using Node's built-in `node:test` and `node:assert/strict`:
  - `.env` parsing (quotes, comments, blank lines, existing env precedence, missing file tolerance, auto-generated 32-byte base64 key).
  - `seedDemo` against an in-process stub HTTP server:
    - First run creates user (`201`), logs in, adds 5 movies, syncs statuses.
    - Second run handles `409` cleanly, adds 0 duplicate movies, syncs 0 statuses (strict idempotency).
    - Preserves existing `posterUrl` when syncing status.
    - `waitForApiReady` retries on connection refused / 5xx and succeeds once API responds with `401`.
- **Full suite verification**: Run `npm run verify` and confirm zero errors/warnings.
- **Live end-to-end smoke test**: Start `npm start`, verify all three services come up, auto-seed completes, `http://localhost:5173` serves the app, demo login returns a valid JWT, `GET /api/watchlist` returns the 5 seeded movies, and shutting down leaves ports `5101`, `5269`, and `5173` free.
- **Docker static validation**: Carefully inspect all Dockerfiles, `nginx.conf`, `.dockerignore`, and `docker-compose.yml` for path, port, volume isolation, and reverse-proxy correctness (Docker CLI is not installed in this environment, so Docker runtime execution cannot be verified locally).
