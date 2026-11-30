# Movie Metadata Enrichment Design (Year, Director, Poster)

**Date:** 2026-11-30  
**Status:** Draft for user review  
**Scope:** Enrich Search Catalog results and Watchlist entries with release **Year**, **Director**, and **Poster** across `MovieWatchlist` (.NET backend + SQLite schema migration), `frontend/` (React + CSS Modules), and `scripts/seed-demo.ps1`.

---

## 1. Goals & Requirements

Improve movie scanability and usefulness in both the **Search Catalog** and **My Watchlist** panels without inflating OMDb API usage or breaking offline/manual workflows:

- **Search Catalog (`GET /api/movies/search`)**: Show each movie's **Poster** thumbnail and release **Year** alongside title and IMDb ID, parsed from OMDb's existing `?s=` search payload at **zero extra OMDb API calls**.
- **Watchlist Entries (`POST /api/watchlist`, `GET /api/watchlist`, `PUT /api/watchlist/{id}`)**: Persist and display optional `year`, `director`, and `posterUrl` on every saved entry.
- **Best-effort Director enrichment on Add**: Because OMDb's `?s=` search endpoint omits `Director`, `POST /api/watchlist` performs a single best-effort OMDb detail lookup (`?i=<imdbId>&type=movie`) when an entry has an `imdbId` and is missing `director`, `year`, or `posterUrl`. If the lookup fails, times out, is unconfigured, or returns `"N/A"`, the movie still saves cleanly with whatever fields are available.
- **Manual Add & Inline Edit**: Allow users to enter and edit optional **Year** and **Director** on any watchlist entry (both manual and catalog-added), while preserving `imdbId` and `posterUrl` as immutable catalog metadata.
- **Non-destructive SQLite migration**: Upgrade existing v1 `movie-watchlist.db` databases in-place during startup initialization without losing existing entries.
- **Clean Architecture & TDD**: Preserve strict layer boundaries (Domain → Application ports/use cases → Infrastructure → API) and cover every change with automated backend (xUnit) and frontend (Vitest/RTL) tests.

### Non-goals (deliberate boundaries)

- No per-result OMDb `?i=` fan-out during catalog search (would multiply API quota usage by 11× per page).
- No server-side caching layer or background job queue for metadata enrichment.
- No extra OMDb fields beyond `Year`, `Director`, and `Poster` (no plot/runtime/ratings/cast).
- No user-editable poster URL input in UI forms.
- No changes to the `Auth` microservice.

---

## 2. Backend Design (`services/MovieWatchlist`)

### 2.1 Domain Layer (`Ballastlane.MovieWatchlist.Domain`)

Extend `WatchlistEntry` with three optional properties:

- `int? Year { get; private set; }`
- `string? Director { get; private set; }`
- `string? PosterUrl { get; }`

Validation helpers on `WatchlistEntry`:

- `ValidateYear(int? year)`: returns `null` when `year is null`; otherwise requires `year is >= 1888 and <= 2100`, throwing `ArgumentException("Year must be a whole number between 1888 and 2100.", nameof(year))`.
- `NormalizeDirector(string? director)`: trims whitespace; returns `null` when `null` or empty; requires length `<= 200`, throwing `ArgumentException("Director must be at most 200 characters.", nameof(director))`.
- `ValidatePosterUrl(string? posterUrl)`: trims whitespace; returns `null` when `null` or empty; requires length `<= 2048` and `Uri.TryCreate(normalized, UriKind.Absolute, out var uri)` with `uri.Scheme is "http" or "https"`, throwing `ArgumentException("Poster URL must be a valid HTTP or HTTPS URL up to 2048 characters.", nameof(posterUrl))`.

Factory and mutation signatures (defaulting new parameters to `null` for ergonomics):

- `WatchlistEntry.Create(Guid id, Guid ownerId, string? title, string? imdbId, DateTimeOffset createdAt, int? year = null, string? director = null, string? posterUrl = null)`
- `WatchlistEntry.Rehydrate(Guid id, Guid ownerId, string? title, string? status, string? imdbId, DateTimeOffset createdAt, int? year = null, string? director = null, string? posterUrl = null)`
- `entry.Update(string? title, string? status, int? year = null, string? director = null)` — validates all inputs atomically before mutating `Title`, `Status`, `Year`, and `Director` (`ImdbId` and `PosterUrl` remain unchanged).

### 2.2 Application Layer (`Ballastlane.MovieWatchlist.Application`)

#### Ports
- `MovieSearchItem(string Title, string ImdbId, int? Year = null, string? PosterUrl = null)`
- New focused port `IMovieDetailsProvider` (Interface Segregation Principle):
  - `Task<MovieDetails?> GetByImdbIdAsync(string imdbId, CancellationToken cancellationToken)`
  - `public sealed record MovieDetails(int? Year, string? Director, string? PosterUrl);`
- `IWatchlistRepository.UpdateAsync` signature extended to:
  - `Task<WatchlistEntry?> UpdateAsync(Guid ownerId, Guid id, string title, string status, int? year, string? director, CancellationToken cancellationToken)`

#### Use Cases
- **`AddWatchlistEntryUseCase(IWatchlistRepository entries, IMovieDetailsProvider? detailsProvider = null)`**:
  1. Extend `Request(string? Title, string? ImdbId, int? Year = null, string? Director = null, string? PosterUrl = null)`.
  2. Validate all request fields upfront (`title`, `imdbId`, `year`, `director`, `posterUrl`), collecting all field validation errors into `Errors` dictionary (same pattern as `UpdateWatchlistEntryUseCase`). Return validation failure without calling OMDb or the repository if any field is invalid.
  3. If `validImdbId is not null` and `detailsProvider is not null` and any of `(year, director, posterUrl)` is `null`:
     - Call `await detailsProvider.GetByImdbIdAsync(validImdbId, cancellationToken)` inside best-effort handling (provider itself returns `null` on external failure; only caller `OperationCanceledException` propagates).
     - Merge only missing fields: `year ??= details.Year`, `director ??= details.Director`, `posterUrl ??= details.PosterUrl` (caller-supplied values take precedence).
  4. Construct `WatchlistEntry.Create(...)` and persist via `entries.AddAsync(entry, cancellationToken)`. Duplicate `(OwnerId, ImdbId)` still returns `Duplicate = true` (`409 Conflict`).
- **`UpdateWatchlistEntryUseCase(IWatchlistRepository entries)`**:
  1. Extend `Request(string? Title, string? Status, int? Year = null, string? Director = null)`.
  2. Validate `title`, `status`, `year`, and `director`, collecting all errors into `Errors`.
  3. Call `entries.UpdateAsync(ownerId, entryId, normalizedTitle, validStatus, validYear, normalizedDirector, cancellationToken)`.

### 2.3 Infrastructure Layer (`Ballastlane.MovieWatchlist.Infrastructure`)

#### OMDb Provider (`OmdbMovieSearchProvider`)
Implements both `IMovieSearchProvider` and `IMovieDetailsProvider` (registered in DI so both interfaces resolve to the typed `HttpClient` provider):

- **Search parsing (`SearchAsync`)**:
  - Continue requiring valid `Title` and `imdbID` on each search item.
  - Parse optional `Year`: read string property; extract leading 4 ASCII digits (handles `"1999"` and range forms like `"1999–2003"`); accept if within `1888..2100`, otherwise `null`. Never fail the search page due to `"N/A"` or unexpected year text.
  - Parse optional `Poster`: read string property; treat `"N/A"` or invalid/non-HTTP(S) URLs as `null`. Never fail the search page due to missing/malformed poster.
- **Detail lookup (`GetByImdbIdAsync`)**:
  - If `settings.ApiKey` is blank, return `null` immediately.
  - Request `?apikey={apiKey}&i={imdbId}&type=movie` with the same linked `settings.Timeout` + caller `cancellationToken`.
  - On non-success HTTP status, timeout, `HttpRequestException`, `JsonException`, or `Response != "True"`, log a warning (without secrets) and return `null`. Propagate `OperationCanceledException` only when the caller's `cancellationToken` is canceled.
  - Parse optional `Year` (same helper), `Director` (trim, treat `"N/A"` or blank as `null`, truncate/ignore if >200 chars -> `null` if invalid via `NormalizeDirector` guard), and `Poster` (same helper). Return `new MovieDetails(year, director, posterUrl)`.

#### SQLite Persistence (`SqliteDatabase` & `SqliteWatchlistRepository`)
- **v2 Schema**:
  ```sql
  CREATE TABLE WatchlistEntries (
      Id TEXT PRIMARY KEY NOT NULL,
      OwnerId TEXT NOT NULL,
      Title TEXT NOT NULL,
      Status TEXT NOT NULL CHECK (Status IN ('planned', 'watched')),
      ImdbId TEXT,
      CreatedAt TEXT NOT NULL,
      Year INTEGER CHECK (Year IS NULL OR (Year >= 1888 AND Year <= 2100)),
      Director TEXT,
      PosterUrl TEXT
  )
  ```
- **In-place v1 → v2 migration (`SqliteDatabase.InitializeAsync`)**:
  - Keep rejecting Auth databases (`Users` table present) and incompatible tables/indexes.
  - When `WatchlistEntries` already exists:
    - If `Normalize(existing)` matches the v2 schema DDL, continue.
    - If `Normalize(existing)` matches the exact v1 schema DDL (the 6-column table without `Year`, `Director`, `PosterUrl`), execute inside the active transaction:
      - `ALTER TABLE WatchlistEntries ADD COLUMN Year INTEGER CHECK (Year IS NULL OR (Year >= 1888 AND Year <= 2100))`
      - `ALTER TABLE WatchlistEntries ADD COLUMN Director TEXT`
      - `ALTER TABLE WatchlistEntries ADD COLUMN PosterUrl TEXT`
    - Otherwise throw `InvalidOperationException("MovieWatchlist database schema is incompatible at WatchlistEntries.")`.
  - Note: After `ALTER TABLE`, verify that subsequent `InitializeAsync()` calls recognize the migrated table definition as valid v2 (comparing normalized DDL against both freshly created and `ALTER TABLE`-produced whitespace variants, or matching via normalized DDL where whitespace around commas/parens is canonicalized).
- **`SqliteWatchlistRepository`**:
  - `AddAsync`: insert `Id, OwnerId, Title, Status, ImdbId, CreatedAt, Year, Director, PosterUrl`.
  - `ListAsync`: select all 9 columns and hydrate via `WatchlistEntry.Rehydrate`.
  - `UpdateAsync`: update `Title`, `Status`, `Year`, `Director` and `RETURNING` all 9 columns.

### 2.4 API Layer (`Ballastlane.MovieWatchlist.Api`)

- `MovieSearchItemResponse(string Title, string ImdbId, int? Year, string? PosterUrl)`
- `WatchlistEntryResponse(Guid Id, string Title, string Status, string? ImdbId, int? Year, string? Director, string? PosterUrl)`
- `SearchMoviesEndpoint`: maps `i.Year` and `i.PosterUrl` onto `MovieSearchItemResponse`.
- `AddWatchlistEntryEndpoint` & `UpdateWatchlistEntryEndpoint`: bind the expanded `Request` records and return `WatchlistEntryResponse.From(result.Entry!)`.
- Update `UpdateWatchlistEntryEndpoint` OpenAPI summary to `"Update a watchlist entry"`.

---

## 3. Frontend Design (`frontend/`)

### 3.1 Model & Validation (`src/features/watchlist/model/`)

- `types.ts`:
  - `MovieSearchItem`: `{ title: string; imdbId: string; year: number | null; posterUrl: string | null }`
  - `WatchlistEntry`: `{ id: string; title: string; status: WatchlistStatus; imdbId: string | null; year: number | null; director: string | null; posterUrl: string | null }`
  - `AddWatchlistEntryRequest`: `{ title: string; imdbId?: string | null; year?: number | null; director?: string | null; posterUrl?: string | null }`
  - `UpdateWatchlistEntryRequest`: `{ title: string; status: WatchlistStatus; year?: number | null; director?: string | null }`
- `validation.ts`:
  - Constants: `MIN_MOVIE_YEAR = 1888`, `MAX_MOVIE_YEAR = 2100`, `MAX_MOVIE_DIRECTOR_LENGTH = 200`.
  - `parseMovieYear(raw: string): number | null`: trims; returns `null` if blank; parses strict integer (`/^\d{4}$/`) otherwise `NaN` handled by validator.
  - `validateMovieYear(raw: string): string | undefined`: blank is valid; non-integer or out of `1888..2100` returns `"Year must be a whole number between 1888 and 2100."`.
  - `normalizeMovieDirector(raw: string): string | null`: trims; returns `null` if blank.
  - `validateMovieDirector(raw: string): string | undefined`: blank is valid; length > 200 returns `"Director must be at most 200 characters."`.

### 3.2 Reusable Poster Component (`src/features/watchlist/components/MoviePoster/`)

- `MoviePoster.tsx` + `MoviePoster.module.css`:
  - Props: `posterUrl: string | null`, `title: string`.
  - Renders a compact `40px × 60px` (`2:3` aspect ratio, `border-radius: 0.375rem`, `flex-shrink: 0`) thumbnail with `object-fit: cover`, `loading="lazy"`, and `alt=""` (decorative since the movie title is rendered immediately beside it).
  - Tracks failed image URL in local state (resetting automatically when `posterUrl` changes, e.g. keyed by `posterUrl` or comparing `failedUrl === posterUrl`).
  - When `posterUrl` is `null` or fails to load (`onError`), renders a subtle slate film-frame SVG placeholder (`aria-hidden="true"`).

### 3.3 Search Catalog (`MovieSearchTab`)

- Each result row displays:
  - Left: `<MoviePoster posterUrl={item.posterUrl} title={item.title} />`
  - Middle:
    - Movie title (`item.title`)
    - Metadata line: release year (`{item.year}` when non-null) alongside the clickable IMDb badge (`item.imdbId`).
  - Right: `Add` / `Adding` / `In Watchlist` button.
- `WatchlistPage.handleAddSearchResult` forwards `{ title: item.title, imdbId: item.imdbId, year: item.year, posterUrl: item.posterUrl }` to `addEntry`.

### 3.4 Watchlist Rows & Filtering (`WatchlistPanel` & `WatchlistItemRow`)

- **Display row**:
  - Show status toggle pill, `<MoviePoster />`, title, optional secondary info line (`1999 · Directed by Lana Wachowski, Lilly Wachowski` — rendering only present parts), and IMDb / Manual badge.
  - 1-click status toggle calls `onUpdate(entry.id, { title: entry.title, status: nextStatus, year: entry.year, director: entry.director })` so existing metadata is never cleared.
- **Inline edit form**:
  - Fields: `Title` (required), `Status` (select), `Year` (optional, `type="text"`, `inputMode="numeric"`, placeholder `e.g. 1999`), `Director` (optional, `type="text"`, placeholder `e.g. Denis Villeneuve`).
  - Validates `title`, `year`, and `director` inline before saving.
  - Submits `{ title, status, year: parseMovieYear(editYear), director: normalizeMovieDirector(editDirector) }`.
- **Client-side text filter (`WatchlistPanel`)**:
  - Matches `entry.title`, `entry.director`, or `entry.year?.toString()` (case-insensitive substring match). Update search placeholder to `"Filter by title, director, or year..."`.

### 3.5 Manual Add Form (`ManualAddTab`, `AddMoviePanel`, `WatchlistPage`)

- Add optional **Year** (`inputMode="numeric"`, placeholder `e.g. 2016`) and **Director** (placeholder `e.g. Denis Villeneuve`) inputs below **Movie title**.
- Lift `manualDraft: { title: string; year: string; director: string }` in `WatchlistPage` (replacing `manualTitle`) so drafts across all three fields survive mobile ↔ desktop resizes.
- Switching from Search Catalog to Manual Add (`onSwitchToManual(prefillTitle)`) sets `{ title: prefillTitle, year: '', director: '' }` so metadata from a previous unrelated manual draft does not carry over.
- On submit, validates `title`, `year`, and `director`, calls `onAdd({ title, year, director })`, and resets `manualDraft` to empty strings on success. Maps backend field errors for `title`, `year`, and `director` to their respective inputs.

### 3.6 Demo Seed (`scripts/seed-demo.ps1`)

- Add `year` and `director` to manual seed entries (`Arrival`: `2016`, `Denis Villeneuve`; `Spirited Away`: `2001`, `Hayao Miyazaki`) and optional `year` on IMDb seed entries (allowing the API to enrich `director` and `posterUrl` when OMDb is configured, while still working offline).
- Forward `year` and `director` on status-sync `PUT` calls so seeding preserves enriched/manual metadata.

---

## 4. Error Handling & Edge Cases

- **OMDb detail failure / timeout / missing API key**: `GetByImdbIdAsync` returns `null`; `AddWatchlistEntryUseCase` still saves the entry using search-supplied `year`/`posterUrl` and `director = null`.
- **OMDb `"N/A"` values**: Normalized to `null` for `Year`, `Director`, and `PosterUrl` rather than stored literally or causing `502 Bad Gateway`.
- **Broken external poster URLs**: `MoviePoster` catches `onError` and swaps cleanly to the inline SVG placeholder without broken image icons or layout shift.
- **Clearing optional metadata**: Clearing `Year` or `Director` in inline edit sends `null`, cleanly clearing the stored column without touching `ImdbId` or `PosterUrl`.
- **Existing SQLite databases**: Migrated once inside a transaction; if any statement fails, SQLite rolls back cleanly without corrupting existing rows.

---

## 5. Testing Strategy (TDD)

### Backend (`dotnet test`)
- `WatchlistEntryTests`: valid/invalid `Year` boundaries (`1887`, `1888`, `2100`, `2101`), `Director` trimming/null/200-char limit, `PosterUrl` valid `http`/`https`, blank → `null`, non-HTTP scheme / >2048 rejection, `Update` updating `Year`/`Director` while preserving `ImdbId`/`PosterUrl`.
- `SqliteDatabaseTests`: v1 table with existing rows migrates in-place to v2 preserving rows, repeatable `InitializeAsync()` after migration succeeds, `CHECK` constraint rejects out-of-range `Year`, incompatible table still throws.
- `SqliteWatchlistRepositoryTests`: round-trip `AddAsync`, `ListAsync`, and `UpdateAsync` with populated and null `Year`/`Director`/`PosterUrl`.
- `OmdbMovieSearchProviderTests`: search parses `Year` (including `"1999–2003"` and `"N/A"` → `null`) and `Poster` (`https://...` and `"N/A"` → `null`); `GetByImdbIdAsync` parses `Director`/`Year`/`Poster`, maps `"N/A"` to `null`, returns `null` on missing API key / HTTP error / timeout / malformed JSON / `Response: "False"`, and propagates caller cancellation.
- `AddWatchlistEntryUseCaseTests` & `AddWatchlistEntryEndpointTests`: enriches missing `Director`/`Year`/`PosterUrl` when `ImdbId` is set, preserves caller-provided values, succeeds when details provider returns `null`, skips detail call for manual entries (no `ImdbId`), validates invalid `year`/`director`/`posterUrl` with `400`.
- `UpdateWatchlistEntryUseCaseTests` & `UpdateWatchlistEntryEndpointTests`: updates and clears `Year`/`Director`, validates invalid inputs, preserves `ImdbId` and `PosterUrl`.

### Frontend (`npm test`, `npm run typecheck`, `npm run build`, `npm run lint`)
- `validation.test.ts`: `validateMovieYear`, `parseMovieYear`, `validateMovieDirector`, `normalizeMovieDirector`.
- `watchlistFlow.test.tsx`:
  - Search Catalog renders movie year and poster thumbnail (and falls back cleanly when `posterUrl` is `null` or errors), and passes `year` + `posterUrl` on Add.
  - Watchlist row displays enriched `year`, `director`, and poster thumbnail.
  - Manual Add accepts optional `year` and `director`, validates invalid year, and preserves draft fields across mobile/desktop resizes.
  - 1-click status toggle preserves `year` and `director`; inline edit updates/clears `year` and `director`; client-side filter matches by director and year.
