# Ballastlane challenge

Project documents are in [`docs/`](docs/):

- [Challenge brief](docs/challenge.md) and [PDF copy](docs/challenge.pdf)
- [Backend decisions](docs/decision-options.md)
- [Movie watchlist user stories](docs/user-stories.md) and [implementation tasks](docs/movie-watchlist-api-tasks.md)
- [Auth API specification](docs/auth-api-spec.md) and [implementation tasks](docs/auth-api-tasks.md)
- [Frontend design specification](docs/superpowers/specs/2026-11-29-frontend-design.md) and [implementation plan](docs/superpowers/plans/2026-11-29-frontend.md)

## Backend

The .NET 10 [Ballastlane solution](services/Ballastlane.slnx) groups two independent services:

- **Auth** (`services/Auth/`): registration, login, JWT issuance, and the authenticated account. SQLite persistence owns only the `Users` table.
- **MovieWatchlist** (`services/MovieWatchlist/`): OMDb movie search and personal watchlist CRUD, validating Auth-issued JWTs locally. SQLite persistence owns only the `WatchlistEntries` table in a separate database file.

Each service has `src/Ballastlane.<Service>.Api`, `.Application`, `.Domain`, and `.Infrastructure`, plus `tests/Ballastlane.<Service>.Tests`. Project names, assembly names, and root namespaces match. Namespaces append the folder path, for example `Ballastlane.Auth.Application.UseCases.Login` and `Ballastlane.MovieWatchlist.Application.UseCases.AddWatchlistEntry`. Dependencies point inward within each service; there are no project references between services. Integration uses the shared JWT contract, and each service owns its own domain types and SQLite schema.

Domain entities live in each service's `.Domain` project. Application use cases live in its `.Application/UseCases/<UseCaseName>` folder, one folder per use case; each class, record, interface, and enum has its own file.

Each handler is named `<UseCaseName>UseCase` (for example, `LoginUseCase` or `AddWatchlistEntryUseCase`). Its folder contains a `DependencyInjection.cs` with an `Add<UseCaseName>UseCase` method that registers the handler as scoped. Each API host calls these extensions when composing the application. Application references the DI abstractions package for these registrations. All DI registration extension classes use the name `DependencyInjection` in a matching file, scoped to their own namespace and folder.

HTTP endpoint definitions live in each host's `UseCases/<UseCaseName>/<UseCaseName>Endpoint.cs`. Each slice owns its route, authorization metadata, and HTTP result mapping. `Program.cs` composes the host and calls each slice's `Map<UseCaseName>Endpoint` method on its route group (`/api/auth`, `/api/watchlist`, `/api/movies`).

## Build and test

Run the full solution build and test suite from the repository root (no live OMDb key or running Auth process is required for automated tests):

```powershell
dotnet build services/Ballastlane.slnx
dotnet test services/Ballastlane.slnx
```

## Running AuthApi locally

For local development, set these variables in the AuthApi terminal. Generate a random signing key and keep it stable between runs if existing access tokens must remain valid; do not commit it.

```powershell
$env:ConnectionStrings__AppDb = "Data Source=$((Get-Location).Path)/ballastlane.db"
$env:Auth__Jwt__Issuer = "ballastlane"
$env:Auth__Jwt__Audience = "ballastlane-clients"
# Optional: access token lifetime in seconds (defaults to 3600 = 1 hour; allowed: 1..86400).
# $env:Auth__Jwt__ExpirationSeconds = "3600"
$key = [byte[]]::new(32)
[System.Security.Cryptography.RandomNumberGenerator]::Fill($key)
$env:Auth__Jwt__SigningKeyBase64 = [Convert]::ToBase64String($key)
```

Start AuthApi from the repository root:

```powershell
$env:ASPNETCORE_URLS = "http://localhost:5101"
dotnet run --project services/Auth/src/Ballastlane.Auth.Api --no-launch-profile
```

Auth routes are `POST /api/auth/register`, `POST /api/auth/login`, and authenticated `GET /api/auth/me`. HTTPS termination is required when the host is exposed outside local development.

To try them in Rider, open [Ballastlane.Auth.Api.http](services/Auth/src/Ballastlane.Auth.Api/Ballastlane.Auth.Api.http) and run registration, login, then `/me` in order. Login saves the access token for `/me`. The file defaults to the Rider HTTP profile's port `5268`; set `baseUrl` to `http://localhost:5101` when using the command above. The sample credentials are for local testing; repeated registration returns `409`, after which you can log in normally.

Startup creates only the auth schema. If an existing SQLite file contains tables from an earlier scaffold, they are left untouched; startup performs no destructive migration.

## Running MovieWatchlistApi locally

MovieWatchlistApi runs on its own local port (`5269`) and **must** use a separate SQLite database file from AuthApi (startup rejects an Auth database containing `Users` and rejects in-memory/URI SQLite paths).

Configure MovieWatchlistApi with the **exact same** JWT issuer, audience, and base64 signing key that AuthApi is using. If AuthApi is already running, reuse its existing `Auth__Jwt__SigningKeyBase64` value — do **not** regenerate the running Auth signing key. `Omdb__ApiKey` is optional: omitting it allows startup and all watchlist CRUD operations while `GET /api/movies/search` returns `503`.

```powershell
$env:ConnectionStrings__AppDb = "Data Source=$((Get-Location).Path)/movie-watchlist.db"
$env:Auth__Jwt__Issuer = "ballastlane"
$env:Auth__Jwt__Audience = "ballastlane-clients"
$env:Auth__Jwt__SigningKeyBase64 = "<same-base64-signing-key-as-AuthApi>"
# Optional: set only if you want live OMDb search; do not commit real keys.
# $env:Omdb__ApiKey = "<your-omdb-api-key>"
$env:ASPNETCORE_URLS = "http://localhost:5269"
dotnet run --project services/MovieWatchlist/src/Ballastlane.MovieWatchlist.Api --no-launch-profile
```

All MovieWatchlist routes require a valid `Authorization: Bearer <accessToken>` header obtained from AuthApi:

1. Register an account via `POST /api/auth/register` (returns `201`, or `409` if already registered).
2. Sign in via `POST /api/auth/login` and copy `accessToken` from the `200` JSON response.
3. Call MovieWatchlistApi with `Authorization: Bearer <accessToken>`:
   - `GET /api/movies/search?title=<query>&page=<1-100>` (`page` defaults to `1`; returns `{items:[{title,imdbId}],page,totalResults}`, or `503` when `Omdb__ApiKey` is unset)
   - `POST /api/watchlist` with `{"title":"...","imdbId":"tt..."}` (`imdbId` optional/null for manual entries; returns `201`)
   - `GET /api/watchlist` (returns `200` array ordered by creation time ascending, then ID ascending)
   - `PUT /api/watchlist/{id}` with `{"title":"...","status":"planned"|"watched"}` (returns `200`)
   - `DELETE /api/watchlist/{id}` (returns `204` with empty body)

To try all routes in Rider or an HTTP client, open [Ballastlane.MovieWatchlist.Api.http](services/MovieWatchlist/src/Ballastlane.MovieWatchlist.Api/Ballastlane.MovieWatchlist.Api.http), set `@accessToken` to the JWT returned by `POST /api/auth/login` (or reuse `{{authAccessToken}}` saved by `Ballastlane.Auth.Api.http`), and run the requests in order.

### Deliberate limits

- `GET /api/watchlist` returns all entries for the authenticated owner ordered by creation time ascending, then ID ascending, with **no pagination** in this small-list exercise.
- OMDb search uses a fixed 10-second upstream timeout with no caching, retries, catalog mirroring, or detail lookups.
- Startup idempotently creates only `WatchlistEntries` and its indexes with no seed data or destructive migrations; incompatible existing schemas fail clearly while preserving existing data.

## CORS configuration (optional, for split-origin hosting)

Both `AuthApi` and `MovieWatchlistApi` support opt-in allowlisted CORS via `Cors:AllowedOrigins` (disabled by default so cross-origin browser requests are blocked unless explicitly permitted):

```powershell
# Example: allow the local Vite dev server or a deployed frontend origin
$env:Cors__AllowedOrigins__0 = "http://localhost:5173"
```

- Every configured entry must be an explicit `http` or `https` origin without wildcards (`*`), paths, queries, or trailing slashes; invalid values fail startup.
- `AuthApi` allows `GET, POST`; `MovieWatchlistApi` allows `GET, POST, PUT, DELETE`; both allow `Authorization` and `Content-Type` headers without cookies (`AllowCredentials` is disabled).

## Frontend

The React + TypeScript + Vite + Tailwind CSS v4 web application lives in [`frontend/`](frontend/). It mirrors the backend's vertical-slice structure (`src/features/auth/`, `src/features/watchlist/`, `src/lib/http/`, `src/components/ui/`).

### Setup and verification

```powershell
npm --prefix frontend install
npm --prefix frontend run test
npm --prefix frontend run typecheck
npm --prefix frontend run lint
npm --prefix frontend run build
```

### Running locally

1. Start `AuthApi` on `http://localhost:5101` and `MovieWatchlistApi` on `http://localhost:5269` (with the same JWT issuer, audience, and signing key as shown above).
2. *(Optional)* Seed demo credentials and sample movies via the standalone idempotent script (calls the real HTTP APIs without modifying backend startup):

```powershell
./scripts/seed-demo.ps1
```

Default demo credentials created by the script:
- **Email:** `demo@ballastlane.local`
- **Password:** `DemoPassphrase123!`

3. Start the frontend dev server:

```powershell
npm --prefix frontend run dev
```

Open `http://localhost:5173`. By default, `vite.config.ts` proxies `/api/auth` to `http://localhost:5101` and `/api/watchlist` + `/api/movies` to `http://localhost:5269` (overridable via `VITE_DEV_AUTH_PROXY_TARGET` and `VITE_DEV_WATCHLIST_PROXY_TARGET`).

### Production build and deployment topologies

The production bundle (`frontend/dist/`, built via `npm --prefix frontend run build`) supports two deployment patterns (see [`frontend/.env.example`](frontend/.env.example)):

1. **Same-origin reverse proxy:** Leave `VITE_AUTH_API_URL` and `VITE_WATCHLIST_API_URL` unset. Route `/api/auth/*` to `AuthApi`, `/api/watchlist/*` and `/api/movies/*` to `MovieWatchlistApi`, and serve `index.html` as the SPA fallback for client routes (`/login`, `/register`, `/watchlist`).
2. **Split-origin static host + APIs:** Set `VITE_AUTH_API_URL` and `VITE_WATCHLIST_API_URL` to the deployed HTTPS origins at build time, configure `Cors:AllowedOrigins` on both APIs with the exact frontend origin, and enable SPA fallback routing (`index.html`) on the static host.

> **Security note:** Because `AuthApi` issues stateless 15-minute bearer JWTs with no cookie/refresh endpoint, the SPA stores the token in `sessionStorage` (cleared when the browser tab closes) and redirects to `/login` on any authenticated `401`. For high-security public deployments, introduce a Backend-for-Frontend (BFF) using `HttpOnly`/`SameSite` cookies alongside refresh/revocation support.
