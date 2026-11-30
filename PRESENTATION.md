# Ballastlane Technical Challenge — Presentation & Thought Process

## 1. User Story & Scope

To drive the implementation from a clear, realistic use case, I built a **Personal Movie Watchlist** application:

> *As a movie fan, I want to create an account, sign in, and manage my own list of movies—searching OMDb or adding entries manually, marking them as planned or watched, editing details, and removing them—so I can keep track of what to watch next.*

Full user stories and acceptance criteria are in [docs/user-stories.md](docs/user-stories.md).

---

## 2. Thought Process & Development Approach

I approached the challenge incrementally, keeping each step verifiable before moving on:

1. **Define constraints and contracts first:** Before writing code, I documented the backend trade-offs ([docs/decision-options.md](docs/decision-options.md)), API contracts, and user stories so every boundary (auth, ownership, error mapping, persistence) was explicit up front.
2. **Build `AuthApi` first (TDD):** Established Clean Architecture, vertical slices, raw SQLite persistence, password hashing (`PasswordHasher<TUser>`), and JWT issuance/validation with automated tests before introducing product logic.
3. **Build `MovieWatchlistApi` independently (TDD):** Implemented watchlist CRUD and optional OMDb search/cover lookup in a separate service that validates Auth-issued JWTs locally—no project references or shared database between the two APIs.
4. **Integrate the React frontend:** Built a clean, responsive SPA mirroring the backend's vertical-slice structure (`features/auth`, `features/watchlist`), communicating through a same-origin proxy (with opt-in CORS support for split-origin deployments).
5. **Optimize reviewer experience:** Added a single `npm start` entrypoint (plus Docker Compose support), automatic idempotent demo seeding (`demo@ballastlane.local` / `DemoPassphrase123!`), and a unified `npm run verify` command.

---

## 3. Architecture & Key Technical Decisions

- **Two independent .NET 10 Minimal APIs (`AuthApi` & `MovieWatchlistApi`):** Grouped in one solution (`services/Ballastlane.slnx`) for developer ergonomics, with zero cross-service project references. Each service owns its own SQLite database file (`Users` vs. `WatchlistEntries`) and integrates strictly through the signed JWT contract (`sub` claim).
- **Clean Architecture + Vertical Slices:** Each service is split into `Domain`, `Application`, `Infrastructure`, and `Api` with dependencies pointing inward. Instead of a mediator or generic service layer, each use case lives in its own folder (`UseCases/<Name>/<Name>UseCase.cs`) with its own `DependencyInjection.cs` and thin HTTP endpoint slice.
- **Direct SQLite Persistence (No EF, Dapper, or MediatR):** Uses `Microsoft.Data.Sqlite` with direct parameterized SQL, idempotent startup schema creation, unique constraints for data integrity, and owner-scoped queries so users can only access or modify their own entries.
- **Graceful Offline Degradation for OMDb:** OMDb API keys remain strictly server-side. If no key is configured or OMDb is unavailable, manual CRUD and the seeded watchlist continue to work without interruption.
- **Frontend (`React` + `TypeScript` + `Vite` + `CSS Modules`):** Keeps feature logic separated into focused hooks and typed HTTP clients, stores the short-lived bearer token in `sessionStorage`, and handles `401` expiry by redirecting back to sign-in.

---

## 4. Testing & Quality

- **Backend (xUnit):** Covers domain invariants, application validation, SQLite persistence, user isolation (preventing cross-user reads/updates/deletes), JWT validation, CORS rules, and OMDb failure/timeout handling with mocked HTTP responses.
- **Frontend (Vitest + React Testing Library) & Scripts:** Covers auth flows, watchlist CRUD, linting (`--max-warnings 0`), strict TypeScript checking, production build, and onboarding/seed script behavior.
- **Single verification command:** `npm run verify` runs the entire backend, script, and frontend verification suite offline.

---

## 5. GenAI Assessment

The separate task-management API GenAI exercise and my reflection on validating, correcting, and handling edge cases are documented in [GENAI.md](GENAI.md), with the generated implementation and prompt history under [gen-ai-tools/](gen-ai-tools/).

---

## 6. Live Demo Walkthrough

1. Start the full stack with `npm start` (or `docker compose up --build`).
2. Sign in with the seeded demo account (`demo@ballastlane.local` / `DemoPassphrase123!`) or register a fresh user to verify data isolation.
3. Filter, search, add (manual or OMDb), update status/metadata, and delete watchlist items.
4. Inspect and test authenticated endpoints via Swagger UI (`http://localhost:5269/swagger`) and run `npm run verify`.
