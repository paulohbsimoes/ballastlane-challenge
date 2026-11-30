# Ballastlane Movie Watchlist

A full-stack personal movie watchlist application composed of three independent components:

- **AuthApi** ([`services/Auth/`](services/Auth/)): .NET 10 service handling registration, login, current-account lookup, and stateless JWT issuance backed by its own SQLite database.
- **MovieWatchlistApi** ([`services/MovieWatchlist/`](services/MovieWatchlist/)): .NET 10 service providing personal watchlist CRUD, optional OMDb movie search & cover lookup, and Swagger UI, validating Auth-issued JWTs locally against its own SQLite database.
- **Frontend SPA** ([`frontend/`](frontend/)): React + TypeScript + Vite + CSS Modules web app communicating with both APIs through a same-origin proxy.

---

## Quick Start (Recommended — No Docker Required)

### Prerequisites

- [.NET 10 SDK](https://dotnet.microsoft.com/download)
- [Node.js 20+](https://nodejs.org/)

### Start everything with one command

From the repository root:

```bash
npm start
```

`npm start` verifies `.NET 10` and `Node.js 20+`, checks that ports `5101`, `5269`, and `5173` are free, installs frontend dependencies automatically on first run, builds the backend solution, starts `AuthApi`, `MovieWatchlistApi`, and the Vite dev server with a freshly generated random 32-byte JWT signing key, idempotently seeds a demo account and 5 sample movies, and prints a ready banner.

| Resource | URL / Value |
| --- | --- |
| **Web App** | `http://localhost:5173` |
| **Demo Email** | `demo@ballastlane.local` |
| **Demo Password** | `DemoPassphrase123!` |
| **Swagger UI** | `http://localhost:5269/swagger` |
| **Auth API** | `http://localhost:5101` |
| **Watchlist API** | `http://localhost:5269` |

Press `Ctrl+C` in the terminal to stop all three processes cleanly.

### Optional: Enable live OMDb movie search & cover auto-fill

The app works completely offline without an API key — all demo movies, filtering, and manual add/edit/delete work out of the box. To enable live movie catalog search and automatic poster/metadata lookup:

1. Copy [`.env.example`](.env.example) to `.env`.
2. Set `OMDB_API_KEY=<your-omdb-api-key>` (free keys are available at [omdbapi.com](https://www.omdbapi.com/apikey.aspx)).
3. Restart `npm start`.

You can also use `.env` to customize ports (`AUTH_PORT`, `WATCHLIST_PORT`, `FRONTEND_PORT`), demo credentials (`DEMO_EMAIL`, `DEMO_PASSWORD`), disable auto-seeding (`AUTO_SEED=false`), or set a fixed `JWT_SIGNING_KEY_BASE64` so browser login sessions survive `npm start` restarts.

---

## What to Try (2-Minute Reviewer Walkthrough)

1. **Sign in with the seeded demo account**: Open `http://localhost:5173` and sign in with `demo@ballastlane.local` / `DemoPassphrase123!` (or click **Create an account** to create a fresh account with an empty watchlist).
2. **Explore and filter the watchlist**: Browse the 5 auto-seeded movies (`The Matrix`, `Inception`, `Interstellar`, `Arrival`, `Spirited Away`), filter by status (`All`, `Planned`, `Watched`), and search by title.
3. **Update status, edit metadata, and delete**: Toggle a movie between `planned` and `watched`, edit its title, release year, director, or poster URL, and remove an entry.
4. **Add a movie**: Create a manual entry with optional metadata (`year`, `director`, `posterUrl`) — or, if `OMDB_API_KEY` is configured in `.env`, search OMDb live and auto-fill cover details.
5. **Inspect the API in Swagger UI**: Open `http://localhost:5269/swagger`, click **Authorize**, and paste a bearer token from `POST /api/auth/login` to exercise the authenticated Watchlist and Movie endpoints directly.

---

## Alternative: Run with Docker Compose

If you prefer containers (requires Docker Desktop / Docker Engine with Compose v2):

```bash
docker compose up --build
```

- **Web App**: `http://localhost:5173` (Nginx serves the production SPA and proxies `/api/auth`, `/api/watchlist`, and `/api/movies` to the backend containers)
- **Swagger UI**: `http://localhost:5269/swagger`
- **Auto-seeded Demo Credentials**: `demo@ballastlane.local` / `DemoPassphrase123!` (seeded automatically by the one-shot `seed` service)
- **Optional `.env`**: Docker Compose reads `.env` in the repository root for `OMDB_API_KEY`, `JWT_SIGNING_KEY_BASE64`, custom ports, and demo credentials.

> **JWT signing key note:** Docker Compose uses a local-evaluation fallback JWT signing key unless `JWT_SIGNING_KEY_BASE64` is set in `.env`, whereas `npm start` auto-generates a fresh random 32-byte key on every run unless `JWT_SIGNING_KEY_BASE64` is set in `.env`. Always provide your own random 32+ byte base64 key outside local evaluation.

Stop containers with `docker compose down` (or `docker compose down -v` to also remove the persisted SQLite volumes).

---

## Run All Tests & Verification

Run the entire backend, onboarding-script, and frontend verification suite in one command (no live OMDb key or running servers required):

```bash
npm run verify
```

`npm run verify` executes each check in sequence and exits non-zero on any failure. You can also run each check individually:

```bash
# Backend build and tests (.NET 10)
dotnet build services/Ballastlane.slnx
dotnet test services/Ballastlane.slnx

# Onboarding & seed script unit tests (Node built-in test runner)
npm run test:scripts

# Frontend typecheck, lint, unit/flow tests, and production build
npm --prefix frontend run typecheck
npm --prefix frontend run lint
npm --prefix frontend run test
npm --prefix frontend run build
```

To re-run the idempotent demo seeder against already-running local APIs:

```bash
npm run seed
```

---

## Architecture & Project Documentation

Project design and specification documents are in [`docs/`](docs/):

- [Challenge brief](docs/challenge.md) and [PDF copy](docs/challenge.pdf)
- [Backend decisions](docs/decision-options.md)
- [Movie watchlist user stories](docs/user-stories.md) and [implementation tasks](docs/movie-watchlist-api-tasks.md)
- [Auth API specification](docs/auth-api-spec.md) and [implementation tasks](docs/auth-api-tasks.md)
- [Frontend design specification](docs/superpowers/specs/2026-11-29-frontend-design.md) and [implementation plan](docs/superpowers/plans/2026-11-29-frontend.md)

### Backend Architecture

The .NET 10 [Ballastlane solution](services/Ballastlane.slnx) groups two independent services with no project references between them:

- **Auth** (`services/Auth/`): registration, login, JWT issuance, and the authenticated account. SQLite persistence owns only the `Users` table.
- **MovieWatchlist** (`services/MovieWatchlist/`): OMDb movie search, cover lookup, and personal watchlist CRUD, validating Auth-issued JWTs locally. SQLite persistence owns only the `WatchlistEntries` table in a separate database file.

Each service follows Clean Architecture with vertical-slice use cases across `src/Ballastlane.<Service>.Api`, `.Application`, `.Domain`, and `.Infrastructure`, plus `tests/Ballastlane.<Service>.Tests`:

- Project names, assembly names, and root namespaces match; namespaces append the folder path (for example `Ballastlane.Auth.Application.UseCases.Login` and `Ballastlane.MovieWatchlist.Application.UseCases.AddWatchlistEntry`). Dependencies point inward within each service; integration across services uses only the shared JWT contract.
- Domain entities live in each service's `.Domain` project. Application use cases live in `.Application/UseCases/<UseCaseName>`, one folder per use case, with each class, record, interface, and enum in its own file.
- Each handler is named `<UseCaseName>UseCase` (for example `LoginUseCase` or `AddWatchlistEntryUseCase`). Its folder contains a `DependencyInjection.cs` with an `Add<UseCaseName>UseCase` extension method that registers the handler as scoped. All DI registration extension classes use the name `DependencyInjection` scoped to their own namespace and folder.
- HTTP endpoint definitions live in each host's `UseCases/<UseCaseName>/<UseCaseName>Endpoint.cs`. Each slice owns its route, authorization metadata, and HTTP result mapping. `Program.cs` composes the host and calls each slice's `Map<UseCaseName>Endpoint` method on its route group (`/api/auth`, `/api/watchlist`, `/api/movies`).

### API Endpoints

#### AuthApi (`http://localhost:5101`)

- `POST /api/auth/register` — registers an account (`201`, or `409` if already registered).
- `POST /api/auth/login` — authenticates and returns a stateless bearer JWT (`200` with `accessToken`). Token lifetime defaults to **1 hour** (`3600` seconds) and is configurable from `1` to `86400` seconds via `Auth__Jwt__ExpirationSeconds`.
- `GET /api/auth/me` — returns the authenticated user profile (`Authorization: Bearer <accessToken>`).

HTTPS termination is required when exposing AuthApi outside local development.

#### MovieWatchlistApi (`http://localhost:5269`)

All MovieWatchlist routes require a valid `Authorization: Bearer <accessToken>` header obtained from AuthApi:

- `GET /api/movies/search?title=<query>&page=<1-100>` — searches OMDb (`page` defaults to `1`; returns `{items:[{title,imdbId,year,posterUrl,director}],page,totalResults}`, or `503` when `Omdb__ApiKey` is unset).
- `GET /api/movies/cover?title=<title>&year=<year>` — looks up cover art and metadata via OMDb (`year` optional; returns `{posterUrl,year,director}`, or `503` when `Omdb__ApiKey` is unset).
- `POST /api/watchlist` — adds a movie with `{"title":"...","imdbId":"tt...","year":1999,"director":"...","posterUrl":"https://..."}` (`imdbId`, `year`, `director`, and `posterUrl` are optional/nullable; returns `201`).
- `GET /api/watchlist` — returns a `200` array of the authenticated user's entries ordered by creation time ascending, then ID ascending.
- `PUT /api/watchlist/{id}` — updates an entry with `{"title":"...","status":"planned"|"watched","year":1999,"director":"...","posterUrl":"https://..."}` (`year`, `director`, and `posterUrl` are optional/nullable; returns `200`).
- `DELETE /api/watchlist/{id}` — deletes an entry (`204` with empty body).

To try requests in Rider or an HTTP client, open [Ballastlane.Auth.Api.http](services/Auth/src/Ballastlane.Auth.Api/Ballastlane.Auth.Api.http) and [Ballastlane.MovieWatchlist.Api.http](services/MovieWatchlist/src/Ballastlane.MovieWatchlist.Api/Ballastlane.MovieWatchlist.Api.http). Note that the Rider HTTP profile defaults `baseUrl` to port `5268` in `Ballastlane.Auth.Api.http`; set `baseUrl` to `http://localhost:5101` when targeting the standard local port.

#### Deliberate Limits

- `GET /api/watchlist` returns all entries for the authenticated owner ordered by creation time ascending, then ID ascending, with **no pagination** in this small-list exercise.
- OMDb search and cover lookups use a fixed 10-second upstream timeout with no caching, retries, or catalog mirroring.
- Startup idempotently creates only each service's own table (`Users` in AuthApi; `WatchlistEntries` and its indexes in MovieWatchlistApi) with no seed data or destructive migrations; MovieWatchlistApi rejects an Auth database containing `Users` and rejects in-memory/URI SQLite paths, preserving existing data on schema incompatibility.

### Frontend Architecture

The React + TypeScript + Vite + CSS Modules web application lives in [`frontend/`](frontend/). It mirrors the backend's vertical-slice structure (`src/features/auth/`, `src/features/watchlist/`, `src/lib/http/`, `src/components/ui/`).

By default, `vite.config.ts` proxies `/api/auth` to `http://localhost:5101` and `/api/watchlist` + `/api/movies` to `http://localhost:5269` (overridable via `VITE_DEV_AUTH_PROXY_TARGET` and `VITE_DEV_WATCHLIST_PROXY_TARGET`).

#### Production Build & Deployment Topologies

The production bundle (`frontend/dist/`, built via `npm --prefix frontend run build`) supports two deployment patterns (see [`frontend/.env.example`](frontend/.env.example)):

1. **Same-origin reverse proxy:** Leave `VITE_AUTH_API_URL` and `VITE_WATCHLIST_API_URL` unset. Route `/api/auth/*` to `AuthApi`, `/api/watchlist/*` and `/api/movies/*` to `MovieWatchlistApi`, and serve `index.html` as the SPA fallback for client routes (`/login`, `/register`, `/watchlist`). This is also the pattern used by [`docker-compose.yml`](docker-compose.yml) and [`frontend/nginx.conf`](frontend/nginx.conf).
2. **Split-origin static host + APIs:** Set `VITE_AUTH_API_URL` and `VITE_WATCHLIST_API_URL` to the deployed HTTPS origins at build time, configure `Cors:AllowedOrigins` on both APIs with the exact frontend origin, and enable SPA fallback routing (`index.html`) on the static host.

> **Security note:** Because `AuthApi` issues stateless bearer JWTs (defaulting to **1 hour**, configurable `1..86400` seconds via `Auth__Jwt__ExpirationSeconds`) with no cookie/refresh endpoint, the SPA stores the token in `sessionStorage` (cleared when the browser tab closes) and redirects to `/login` on any authenticated `401`. For high-security public deployments, introduce a Backend-for-Frontend (BFF) using `HttpOnly`/`SameSite` cookies alongside refresh/revocation support.

### CORS Configuration (Optional, for Split-Origin Hosting)

Both `AuthApi` and `MovieWatchlistApi` support opt-in allowlisted CORS via `Cors:AllowedOrigins` (disabled by default so cross-origin browser requests are blocked unless explicitly permitted):

```powershell
# Example: allow the local Vite dev server or a deployed frontend origin
$env:Cors__AllowedOrigins__0 = "http://localhost:5173"
```

- Every configured entry must be an explicit `http` or `https` origin without wildcards (`*`), paths, queries, or trailing slashes; invalid values fail startup.
- `AuthApi` allows `GET, POST`; `MovieWatchlistApi` allows `GET, POST, PUT, DELETE`; both allow `Authorization` and `Content-Type` headers without cookies (`AllowCredentials` is disabled).

---

## Manual Multi-Terminal Setup (Advanced)

If you prefer running each service manually in separate terminals instead of using `npm start`:

### 1. Start AuthApi (`http://localhost:5101`)

Generate a random 32-byte base64 signing key (keep it stable across runs if existing access tokens must remain valid; never commit real keys):

```powershell
$env:ConnectionStrings__AppDb = "Data Source=$((Get-Location).Path)/ballastlane.db"
$env:Auth__Jwt__Issuer = "ballastlane"
$env:Auth__Jwt__Audience = "ballastlane-clients"
# Optional: access token lifetime in seconds (defaults to 3600 = 1 hour; allowed: 1..86400).
# $env:Auth__Jwt__ExpirationSeconds = "3600"
$key = [byte[]]::new(32)
[System.Security.Cryptography.RandomNumberGenerator]::Fill($key)
$env:Auth__Jwt__SigningKeyBase64 = [Convert]::ToBase64String($key)
$env:ASPNETCORE_URLS = "http://localhost:5101"
dotnet run --project services/Auth/src/Ballastlane.Auth.Api --no-launch-profile
```

### 2. Start MovieWatchlistApi (`http://localhost:5269`)

MovieWatchlistApi **must** use a separate SQLite database file from AuthApi and the **exact same** JWT issuer, audience, and base64 signing key:

```powershell
$env:ConnectionStrings__AppDb = "Data Source=$((Get-Location).Path)/movie-watchlist.db"
$env:Auth__Jwt__Issuer = "ballastlane"
$env:Auth__Jwt__Audience = "ballastlane-clients"
$env:Auth__Jwt__SigningKeyBase64 = "<same-base64-signing-key-as-AuthApi>"
# Optional: set only if you want live OMDb search & cover lookup; do not commit real keys.
# $env:Omdb__ApiKey = "<your-omdb-api-key>"
$env:ASPNETCORE_URLS = "http://localhost:5269"
dotnet run --project services/MovieWatchlist/src/Ballastlane.MovieWatchlist.Api --no-launch-profile
```

### 3. Seed Demo Data (Optional) and Start the Frontend (`http://localhost:5173`)

```powershell
# Optional: idempotently seed demo@ballastlane.local / DemoPassphrase123! and 5 movies
npm run seed
# (Or on Windows PowerShell: ./scripts/seed-demo.ps1)

npm --prefix frontend install
npm --prefix frontend run dev
```
