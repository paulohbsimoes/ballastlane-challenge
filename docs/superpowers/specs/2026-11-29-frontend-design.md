# Movie Watchlist Frontend Design

**Date:** 2026-11-29  
**Status:** Draft for user review  
**Scope:** Production-minded React SPA (`frontend/`), opt-in allowlisted CORS for `AuthApi` and `MovieWatchlistApi`, standalone idempotent demo seed script (`scripts/seed-demo.ps1`), and updated runbook documentation (`README.md`).

---

## 1. Goals & Requirements

Build a responsive, accessible, deployment-ready web application integrating the completed `AuthApi` ([auth-api-spec.md](../../auth-api-spec.md)) and `MovieWatchlistApi` ([movie-watchlist-api-tasks.md](../../movie-watchlist-api-tasks.md)) services, fulfilling the frontend criteria in [challenge.md](../../challenge.md):

- Full authentication flow: account registration, sign-in, session validation on reload, sign-out, and graceful handling of 15-minute JWT expiration.
- Full watchlist CRUD: view personal watchlist, search movies via OMDb with pagination and add results, add movies manually (working fully offline when OMDb is unavailable or unconfigured), update title and status (`planned` ↔ `watched`), and delete entries with confirmation.
- Clean Architecture and vertical feature slicing mirroring the backend's separation of concerns.
- Deployment-ready connectivity supporting both split-origin hosting (static SPA + CORS-enabled APIs) and same-origin reverse-proxy hosting (plus Vite dev proxy for frictionless local development).
- Standalone idempotent demo seeding outside production startup.
- TDD-aligned automated test suite (xUnit for backend CORS + Vitest/React Testing Library for frontend), strict TypeScript, zero lint warnings, zero browser console warnings, and clean production build.

### Non-goals (deliberate boundaries)

- No changes to Auth or MovieWatchlist domain logic, SQLite schemas, or JWT contracts.
- No refresh tokens, server-side logout/revocation, or password reset (explicitly out of scope in `auth-api-spec.md`).
- No movie posters, synopses, release years, or server-side OMDb caching (explicitly excluded in `movie-watchlist-api-tasks.md`).
- No automatic demo seeding during API startup.
- No separate task-management GenAI exercise code inside this frontend.

---

## 2. Stack & Tooling

- **Framework:** React 19 + TypeScript (strict mode) + Vite
- **Routing:** `react-router-dom`
- **Styling:** Tailwind CSS v4 + small custom accessible UI primitives (no heavy component library)
- **State management:** React Context for auth session + focused custom hooks (`useWatchlist`, `useMovieSearch`) for feature state
- **Testing:** Vitest + React Testing Library + `@testing-library/user-event` + `jsdom` (frontend); xUnit + `WebApplicationFactory` (backend CORS)
- **Linting & type checking:** ESLint (with React Hooks & TypeScript rules, `--max-warnings 0`) and `tsc --noEmit`

---

## 3. Deployment & API Integration Architecture

### 3.1 Supported deployment topologies

The frontend reads two optional build-time environment variables (documented in `frontend/.env.example`):

- `VITE_AUTH_API_URL` — base origin of `AuthApi` (e.g., `https://auth.example.com` or `http://localhost:5101`)
- `VITE_WATCHLIST_API_URL` — base origin of `MovieWatchlistApi` (e.g., `https://watchlist.example.com` or `http://localhost:5269`)

`src/config/env.ts` trims whitespace and trailing slashes from both values.

1. **Split-origin deployment (CDN / Static Host → separate API origins):** Set `VITE_AUTH_API_URL` and `VITE_WATCHLIST_API_URL` at build time and configure `Cors:AllowedOrigins` on each .NET API with the frontend's exact origin.
2. **Same-origin / reverse-proxy deployment (and default local dev):** Leave both `VITE_*_API_URL` values empty so requests target relative `/api/auth/*`, `/api/watchlist/*`, and `/api/movies/*`.
   - In production, a reverse proxy routes `/api/auth` to `AuthApi`, `/api/watchlist` and `/api/movies` to `MovieWatchlistApi`, and serves `index.html` for client-side SPA routes (`try_files $uri /index.html` or static host fallback).
   - In local development, `vite.config.ts` proxies `/api/auth` to `VITE_DEV_AUTH_PROXY_TARGET` (default `http://localhost:5101`) and `/api/watchlist` + `/api/movies` to `VITE_DEV_WATCHLIST_PROXY_TARGET` (default `http://localhost:5269`).

### 3.2 Opt-in fail-fast CORS in both .NET APIs

Each service remains completely independent (no shared projects or cross-service references). Both `Ballastlane.Auth.Api` and `Ballastlane.MovieWatchlist.Api` get a self-contained `Cors/DependencyInjection.cs` reading `Cors:AllowedOrigins` (an array of origin strings, configurable via `appsettings.*.json` or environment variables `Cors__AllowedOrigins__0`, etc.):

- **Unset or empty:** CORS middleware does not permit any cross-origin browser requests; existing startup and automated tests require no configuration changes.
- **Configured:** Every entry is validated at startup as a normalized, explicit `http` or `https` origin with no path, query, fragment, or wildcard (`*`). Invalid entries fail startup immediately with a clear, non-secret error message (consistent with `JwtSettings`).
- **Policy details:**
  - `AllowAnyOrigin()` and `AllowCredentials()` are **never** enabled (auth uses `Authorization: Bearer <jwt>`, not cookies).
  - Allowed headers: `Authorization`, `Content-Type`.
  - Allowed methods:
    - `AuthApi`: `GET`, `POST`
    - `MovieWatchlistApi`: `GET`, `POST`, `PUT`, `DELETE`
- **Middleware order:** `UseCors(...)` is placed after `UseExceptionHandler()` (and `UseStatusCodePages()` where present) and **before** `UseAuthentication()` and `UseAuthorization()`, so CORS preflight `OPTIONS` requests succeed without a bearer token.

---

## 4. Frontend Module Structure

All frontend code lives under `frontend/`:

```text
frontend/
├── .env.example
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts
├── eslint.config.js
└── src/
    ├── main.tsx
    ├── index.css
    ├── config/
    │   └── env.ts                     # Reads & normalizes VITE_AUTH_API_URL / VITE_WATCHLIST_API_URL
    ├── lib/
    │   └── http/
    │       ├── apiError.ts            # Typed ApiError + RFC 7807 ProblemDetails parser
    │       └── httpClient.ts          # fetch wrapper, AbortSignal, auth header, 401 handler
    ├── components/
    │   └── ui/
    │       ├── Alert.tsx              # Accessible status/error/info alert banner
    │       ├── Badge.tsx              # Semantic status & source pills
    │       ├── Button.tsx             # Primary, secondary, danger, ghost variants + loading state
    │       ├── ConfirmDialog.tsx      # Accessible modal dialog (Escape, backdrop, focus management)
    │       ├── Input.tsx              # Labelled input with inline error & helper text
    │       └── Spinner.tsx            # Accessible loading indicator
    ├── features/
    │   ├── auth/
    │   │   ├── api/
    │   │   │   └── authApi.ts         # register, login, getCurrentUser
    │   │   ├── model/
    │   │   │   ├── types.ts           # User, AuthTokenResponse, LoginRequest, RegisterRequest
    │   │   │   └── validation.ts      # Email (trimmed <= 254) & password (untrimmed 12-128) rules
    │   │   ├── state/
    │   │   │   ├── tokenStorage.ts    # sessionStorage adapter
    │   │   │   ├── AuthContext.tsx    # Session bootstrap, login, register, logout, 401 expiry
    │   │   │   └── useAuth.ts
    │   │   ├── components/
    │   │   │   ├── GuestOnlyRoute.tsx
    │   │   │   └── ProtectedRoute.tsx
    │   │   └── pages/
    │   │       ├── LoginPage.tsx
    │   │       └── RegisterPage.tsx
    │   └── watchlist/
    │       ├── api/
    │       │   ├── watchlistApi.ts    # list, add, update, remove
    │       │   └── movieSearchApi.ts  # search(title, page, signal)
    │       ├── model/
    │       │   ├── types.ts           # WatchlistEntry, WatchlistStatus, MovieSearchResponse
    │       │   └── validation.ts      # Trimmed title (1-200), status ("planned"|"watched")
    │       ├── hooks/
    │       │   ├── useWatchlist.ts    # Fetch + add/update/delete mutations + per-item busy state
    │       │   └── useMovieSearch.ts  # Search + pagination + AbortController + degraded state
    │       ├── components/
    │       │   ├── AddMoviePanel.tsx      # Tabbed container: Search Catalog | Add Manually
    │       │   ├── MovieSearchTab.tsx     # OMDb search form, results, pagination, 503/502/504 UX
    │       │   ├── ManualAddTab.tsx       # Offline-safe manual movie form
    │       │   ├── WatchlistPanel.tsx     # Summary counts, filters, list & empty states
    │       │   └── WatchlistItemRow.tsx   # Display row, 1-click toggle, inline edit, delete trigger
    │       └── pages/
    │           └── WatchlistPage.tsx
    └── app/
        ├── App.tsx
        ├── AppLayout.tsx              # Header with brand, signed-in email, Sign out button
        └── router.tsx                 # Route table (/, /login, /register, /watchlist, *)
```

Dependency direction within `frontend/src/`:
- `features/*` may depend on `lib/`, `config/`, and `components/ui/`.
- `lib/` and `components/ui/` never depend on `features/`.
- `features/watchlist/` reads session/token access through `features/auth/`'s public hook/client boundary and never duplicates auth persistence logic.

---

## 5. Auth Session, Routing & Security Model

### 5.1 Token storage & identity
- Store the bearer JWT in `sessionStorage` via `tokenStorage.ts`. This survives page reloads in the active tab while clearing automatically when the tab closes (narrower exposure than `localStorage`). Production hardening note in README: migrating to a BFF with `HttpOnly`/`SameSite` cookies is recommended if moving beyond stateless Bearer tokens.
- Never parse JWT claims on the client as authoritative user state; always obtain `{ id, email }` from `GET /api/auth/me`.
- Never log tokens, passwords, or `Authorization` headers to the browser console. Never use `dangerouslySetInnerHTML`. Never send client-supplied `ownerId` or `userId` fields.

### 5.2 Session bootstrap & 401 handling
- On mount, `AuthContext` checks `tokenStorage.getToken()`:
  - If absent: `status = "unauthenticated"`.
  - If present: `status = "checking"`, renders a centered loading state, and calls `GET /api/auth/me`:
    - `200 OK` → `status = "authenticated"`, `user = { id, email }`.
    - `401 Unauthorized` → clears stored token, transitions to `unauthenticated`, and records a session-expired notice (*"Your session expired. Please sign in again."*).
    - Network or `5xx` error → keeps a clean fallback screen / error banner with a **Retry** action and a **Sign out** option so transient AuthApi downtime does not leave a blank screen.
- During active use, `httpClient` invokes a registered `onUnauthorized` callback whenever an **authenticated** request returns `401` (explicitly excluding anonymous `POST /api/auth/login` calls, where `401` means invalid credentials). `AuthContext` responds by clearing `tokenStorage` and user state, causing `ProtectedRoute` to redirect to `/login` with the session-expired notice.
- **Sign out:** Clears `tokenStorage` and in-memory auth state immediately, unmounting `WatchlistPage` (which discards in-memory watchlist entries) and navigating to `/login`.

### 5.3 Routes & auth forms
- `/` — redirects to `/watchlist` if authenticated, otherwise `/login`.
- `/login` (`GuestOnlyRoute`) — Email + password form. Trims email only; **never trims password**. Displays generic inline error on `401` without revealing whether the email exists. Shows session-expired or account-created notices when redirected.
- `/register` (`GuestOnlyRoute`) — Email + password (12–128 characters, **never trimmed**) + confirm password with live inline validation.
  - On `201 Created`: automatically calls `POST /api/auth/login` followed by `GET /api/auth/me` so the user enters `/watchlist` immediately. If the follow-up login fails for any reason, redirects to `/login` with prefilled email and an *"Account created. Please sign in."* banner.
  - On `409 Conflict`: shows *"An account with this email already exists."* with a direct link to `/login`.
- `/watchlist` (`ProtectedRoute`) — Main movie watchlist workspace.
- `*` — Clean Not Found page with a link back to `/`.

---

## 6. UI/UX Layout & User Flows

### 6.1 Visual direction & responsiveness
- Clean light theme built on neutral slate surfaces (`bg-slate-50`, white cards with subtle `border-slate-200`), crisp typography, strong accessible contrast, and semantic accents (`Planned` in indigo/amber, `Watched` in emerald).
- Top navigation bar (`AppLayout`) displays the app title, current user's email, and **Sign out** button.
- Responsive layout on `/watchlist`:
  - **Desktop (`lg+`):** 12-column grid with a sticky left 5-column **Add Movies** panel and right 7-column **My Watchlist** panel so search/manual additions appear immediately alongside the list.
  - **Mobile/tablet:** Stacks vertically with full-width tap targets and readable spacing.
- Keyboard and screen-reader accessible: associated `<label>` elements, `aria-live="polite"` status feedback, `aria-invalid`/`aria-describedby` on form errors, `Enter` submission, `Escape` cancellation on inline edits and confirmation dialogs, and zero browser console warnings.

### 6.2 Add Movies panel (`AddMoviePanel`)
Two clean tabs: **Search Catalog** (default) and **Add Manually**.

- **Search Catalog (`MovieSearchTab`):**
  - Search input (`1–200` trimmed chars) + Search button. Cancels any prior in-flight search request via `AbortController`.
  - Renders `GET /api/movies/search?title=<q>&page=<p>` results (`title`, `imdbId` linking safely to `https://www.imdb.com/title/<imdbId>/` with `target="_blank" rel="noopener noreferrer"`, and an **Add** button).
  - Pagination footer showing result range (e.g., `Showing 1–10 of 42`, `Page 1 of 5`, capped at OMDb/backend limit of 100 pages) with **Previous** and **Next** buttons.
  - **Duplicate awareness:** Cross-references loaded watchlist `imdbId`s to render already-tracked movies as **In Watchlist** (disabled). If a concurrent `409 Conflict` occurs, shows an inline notice and refreshes the watchlist.
  - **Empty search result (`items: []`):** Displays *"No movies found for `<query>`"* with a 1-click **"Add `<query>` manually"** button that switches to Manual Add prefilled with `<query>`.
  - **Degraded / offline states:**
    - `503 Service Unavailable` (missing OMDb key, quota, or 429): renders a calm inline info banner (*"Movie search is currently unavailable. You can still add movies manually."*) with a **Switch to Manual Add** button.
    - `504 Gateway Timeout` / `502 Bad Gateway` / network error: renders an error alert with **Retry** and **Switch to Manual Add** actions.
- **Add Manually (`ManualAddTab`):**
  - Title input (`1–200` trimmed chars, subtle character counter when > 160 chars) + **Add to Watchlist** button.
  - Calls `POST /api/watchlist` with `{ title }` (omits `imdbId`, never calls OMDb). Clears the input and announces success on `201`.

### 6.3 My Watchlist panel (`WatchlistPanel` & `WatchlistItemRow`)
- **Header & filtering:** Shows `Total`, `Planned`, and `Watched` counts, filter tabs (`All`, `Planned`, `Watched`), and an instant client-side title search input (no extra API calls).
- **Entry rows:** Rendered in the exact order returned by `GET /api/watchlist` (creation time ascending, then ID ascending):
  - **1-click status toggle:** Clicking the status pill/button calls `PUT /api/watchlist/{id}` with `{ title: entry.title, status: nextStatus }`. Shows a per-row busy state to prevent duplicate clicks.
  - **Title & source tag:** Displays the entry title alongside an external IMDb ID badge/link (when `imdbId` is non-null) or a subtle `Manual` badge (when `imdbId` is null).
  - **Inline editing:** Clicking **Edit** switches the row into an inline form for `title` and `status` (showing `imdbId` as read-only if present), validates `1–200` trimmed chars, and saves via `PUT /api/watchlist/{id}`. Pressing `Escape` or **Cancel** discards unsaved edits.
  - **Confirmed deletion:** Clicking **Remove** opens `ConfirmDialog` (*"Remove `<title>` from your watchlist?"*). Confirming calls `DELETE /api/watchlist/{id}` (`204 No Content`) and removes the entry from state.
- **Empty states:** Distinct empty state when the watchlist has zero entries vs. zero matches for the current filter (with a **Clear filters** button).

---

## 7. Error Handling & Validation Contract

### 7.1 `ProblemDetails` parsing (`apiError.ts`)
Both .NET APIs return RFC 7807 `application/problem+json`, with a small difference in where human-readable text lives:
- `AuthApi` uses `Results.Problem(detail, statusCode: ...)` (primary message in `detail`, standard HTTP phrase in `title`).
- `MovieWatchlistApi` uses `Results.Problem(statusCode: ..., title: "...")` (primary message in `title`, `detail` often omitted) and `Results.ValidationProblem(errors)` (field-keyed `errors` map).

`parseApiError` handles all cases uniformly:
- Extracts `detail` when non-empty, otherwise falls back to `title`, otherwise falls back to a safe status-based default message.
- Extracts and lower-normalizes keys of `errors` (`Record<string, string[]>`) so field errors (`title`, `status`, `imdbId`, `email`, `password`) render directly under the matching input.
- Safely handles empty response bodies (`204 No Content`, middleware bare `401`) and non-JSON error responses without throwing JSON parse errors.
- Distinguishes network failures (`isNetworkError = true`) and intentional `AbortError` cancellations (`isAborted = true`, silently ignored by UI state).

### 7.2 Status code behavior matrix

| Status | Endpoint context | Frontend behavior |
| --- | --- | --- |
| `400` | Any form/query | Display field-keyed inline errors if present, else form-level alert. |
| `401` | `POST /api/auth/login` | Display inline *"Email or password is invalid."* Stay on `/login`. |
| `401` | Any authenticated endpoint | Invoke `onUnauthorized` → clear session, redirect to `/login` with session-expired banner. |
| `404` | `PUT` / `DELETE /api/watchlist/{id}` | Show *"This movie is no longer in your watchlist."* and refresh/prune local list. |
| `409` | `POST /api/auth/register` | Show *"An account with this email already exists."* with Sign In link. |
| `409` | `POST /api/watchlist` | Show *"This movie is already in your watchlist."* and refresh watchlist state. |
| `502` / `503` / `504` | `GET /api/movies/search` | Show non-fatal search banner with Retry (502/504) and Switch to Manual Add. |
| `500` / Network | Any | Show safe, non-technical error banner with retry option. |

### 7.3 Client-side validation rules
Client-side validation provides immediate feedback while the backend remains authoritative:
- **Email:** Trim whitespace; require non-empty valid email syntax and `length <= 254`.
- **Password:** Do **not** trim; require `length >= 12 && length <= 128`. Confirm password must strictly match on registration.
- **Movie / Search title:** Trim whitespace; require `length >= 1 && length <= 200`.
- **Status:** Strictly `"planned"` or `"watched"`.

---

## 8. Standalone Demo Seeding & Documentation

### 8.1 Idempotent HTTP seed script (`scripts/seed-demo.ps1`)
Satisfies the challenge's demo credentials/data requirement without coupling services or adding startup seeding to production APIs:
- Accepts `-AuthUrl` (default `http://localhost:5101`), `-WatchlistUrl` (default `http://localhost:5269`), `-DemoEmail` (default `demo@ballastlane.local`), and `-DemoPassword` (default `DemoPassphrase123!`).
- Steps:
  1. Calls `POST /api/auth/register` — treats both `201 Created` and `409 Conflict` as success.
  2. Calls `POST /api/auth/login` — obtains bearer JWT.
  3. Calls `GET /api/watchlist` — inspects existing entries so re-running the script does not duplicate manual entries or fail on existing IMDb entries.
  4. Adds missing curated demo entries (e.g., 3 IMDb-backed movies + 2 manual movies) via `POST /api/watchlist`, and sets 2 of them to `watched` via `PUT /api/watchlist/{id}`.
  5. Prints a concise summary with the demo login email/password (never logging the JWT).

### 8.2 Root `README.md` updates
Extend [README.md](../../README.md) with:
- Frontend setup, `npm install`, `npm run dev`, `npm test`, `npm run lint`, and `npm run build`.
- Running the full stack locally (AuthApi + MovieWatchlistApi + optional `Cors:AllowedOrigins` + `scripts/seed-demo.ps1` + frontend).
- Deployment guide covering split-origin hosting (env vars + API CORS config) vs. reverse-proxy hosting, plus SPA fallback routing (`index.html`).

---

## 9. Testing & Verification Strategy

### 9.1 Backend CORS tests (xUnit)
Added to `Ballastlane.Auth.Tests` and `Ballastlane.MovieWatchlist.Tests`:
- Startup rejects malformed origins, paths, and wildcard `*` in `Cors:AllowedOrigins`.
- When `Cors:AllowedOrigins` is unset, cross-origin requests receive no `Access-Control-Allow-Origin` header.
- When `Cors:AllowedOrigins` is configured, preflight `OPTIONS` requests for allowed origins succeed without a JWT and return expected `Access-Control-Allow-Origin`, `Access-Control-Allow-Methods`, and `Access-Control-Allow-Headers` headers; real requests return `Access-Control-Allow-Origin`; disallowed origins do not.

### 9.2 Frontend tests (Vitest + React Testing Library)
- **Unit tests:**
  - `apiError.ts` / `httpClient.ts`: JSON responses, `204` empty body, bare `401`, Auth `detail`-based ProblemDetails, Watchlist `title` + `errors` ValidationProblem, network errors, `AbortError`, and `onUnauthorized` invocation vs. login opt-out.
  - `auth/model/validation.ts` & `watchlist/model/validation.ts`: email trim/length, password untrimmed 12–128 boundary (leading/trailing spaces preserved), title trim 1–200 boundary.
  - `tokenStorage.ts`: get/set/clear in `sessionStorage`.
- **Integration / UI flow tests (mocked HTTP boundary):**
  - Registration: client validation, `409` duplicate email, `201` → auto-login → `/watchlist`, fallback to `/login` when follow-up login fails.
  - Login: `401` stays on `/login` with inline error (no expired-session loop), `200` → `/watchlist`.
  - Session bootstrap & guards: valid stored token restores session via `/api/auth/me`; expired token clears storage and shows expired notice; unauthenticated visit to `/watchlist` redirects to `/login`; Sign out clears state and returns to `/login`.
  - Watchlist & Search flows: empty state, populated list order, OMDb search + pagination + Add result + "In Watchlist" indicator + `409` conflict + empty-result manual shortcut + `503`/`504`/`502` degraded fallback to Manual Add; Manual add offline; 1-click status toggle (`planned` ↔ `watched`); inline edit (`title` + `status` validation & save, `Escape` cancel, `404` stale entry handling); confirmed delete (`ConfirmDialog` cancel and confirm); status + text filters; mid-session `401` redirecting to `/login`.

### 9.3 Completion quality gates
All of the following must pass with zero warnings/errors:
- `dotnet build services/Ballastlane.slnx`
- `dotnet test services/Ballastlane.slnx`
- `npm --prefix frontend run lint`
- `npm --prefix frontend run typecheck`
- `npm --prefix frontend test`
- `npm --prefix frontend run build`
