# MovieWatchlist API implementation tasks

Implements [US-03–08](user-stories.md) using the existing [Auth JWT contract](auth-api-spec.md). Auth registration/login are prerequisites, not work in this backlog.

**Readiness:** MW-00 is complete. The user accepted the contract below. Remaining tasks are ready for ordered implementation subject to their dependencies.

## Accepted implementation contract

Accepted by the user during MW-00. This is the authoritative MovieWatchlist implementation contract. Keep stories and tasks consistent with it.

- Entry response: `{id,title,status,imdbId}`. Persist server-generated UUID ID, JWT owner UUID, title, status, nullable IMDb ID, and server-generated UTC creation time. Never return internal ownership fields.
- Trim title; require 1–200 .NET string characters after trimming. Preserve case/internal whitespace. Search title uses the same limits. No additional movie metadata in this version.
- Status is exactly `planned` or `watched`. New entries start planned; either transition and same-state updates are allowed.
- Omitted/null IMDb ID means manual entry. Otherwise require lowercase `tt` followed by 7–10 ASCII digits, with no whitespace. Empty string is invalid.
- Duplicate non-null IMDb IDs per owner return 409, enforced by SQLite. Different owners may track the same ID. Repeated manual titles are allowed; titles do not define identity.
- Update replaces title and status together. Both are required. ID, owner, IMDb ID, and creation time are immutable. Concurrent updates use last successful write wins.
- List returns all entries ordered by creation time ascending, then ID ascending. No paging for this small-list exercise; record this limit in the runbook.

| Route | Input | Success |
| --- | --- | --- |
| `GET /api/movies/search` | `title` query; `page` integer 1–100, default 1 | 200 `{items:[{title,imdbId}],page,totalResults}` |
| `POST /api/watchlist` | `{title,imdbId?}` | 201 entry |
| `GET /api/watchlist` | None | 200 entry array, including `[]` |
| `PUT /api/watchlist/{id}` | `{title,status}` | 200 updated entry |
| `DELETE /api/watchlist/{id}` | None | 204, empty body |

- All routes require JWT authentication. Missing/invalid tokens return 401. Validate HS256, signature, issuer, audience, expiration, and exactly one valid nonempty UUID `sub`, with 30-second clock skew. Identity never comes from email or client-supplied user IDs.
- Malformed JSON, invalid query/route UUID, and invalid input return 400. Unknown and other-owner entry IDs return identical 404 responses; repeated deletion returns 404. Duplicate IMDb IDs return 409. Unexpected failures return generic 500.
- Errors use `application/problem+json` with `type`, `title`, and `status`; validation errors additionally have field-keyed `errors`. Bearer challenges may retain middleware's empty 401 response. Never expose SQL, exceptions, ownership, tokens, or secrets.
- JSON uses camelCase. Extra request fields cannot override ownership or immutable fields. No single-entry GET or unusable Location URI is required.
- Server searches `https://www.omdbapi.com/` using encoded `apikey`, `s`, `type=movie`, and `page`. No client calls, catalog mirroring, cache, retry, or detail lookup.
- `Omdb:ApiKey` is optional at startup. Missing key makes search return 503 without a provider call. CRUD and adding supplied results never call OMDb.
- Use a fixed 10-second upstream timeout and propagate client cancellation. Explicit movie-not-found maps to empty successful results with totalResults 0. Credential/quota failures and HTTP 429 map to 503; timeout to 504; other HTTP/application failures and malformed payloads to 502. Client cancellation is not an upstream timeout.
- Map only title/IMDb ID; parse totalResults as a nonnegative integer. Invalid upstream fields or values outside the public contract fail with 502, not partial success. Suppress/redact HttpClient URL logging because the query contains the key. Never echo raw provider errors.
- Require a separate SQLite file via MovieWatchlist's `ConnectionStrings:AppDb`; no default to Auth's file or access to its Users table. Use Auth's JWT setting names and matching values; fail startup for missing issuer/audience or invalid base64/key shorter than 32 decoded bytes. No committed secrets or fallback signing keys.
- Idempotently create only `WatchlistEntries` with required values, valid-status constraints, owner/list-order index, and unique partial `(OwnerId, ImdbId)` index for non-null IDs. Use parameterized Microsoft.Data.Sqlite only. No seed data, destructive reset, or migration framework; fail clearly on incompatible existing schema while preserving data.

## Engineering and completion rules

Reuse `services/MovieWatchlist/` and `services/Ballastlane.slnx`; namespaces are `Ballastlane.MovieWatchlist.*`. No cross-service project references or shared domain entities.

- Domain owns entities/invariants. Application references Domain and owns orchestration and narrow persistence/provider ports. Infrastructure implements ports. Api owns HTTP/JWT middleware and composition. No EF, Dapper, Mediator, generic service layer, or generic repository.
- Application: `UseCases/<Name>/<Name>UseCase.cs`, with local `DependencyInjection.cs` and scoped `Add<Name>UseCase`. Api: `UseCases/<Name>/<Name>Endpoint.cs` with `Map<Name>Endpoint`. Program contains composition/mapping calls, not handler bodies. Each type has its own file. All DI extension classes/files use `DependencyInjection` in their own namespaces.
- Inspect touched code/config/tests first. Add focused behavior tests, observe a relevant failure where practical, implement, fix, and retest. Reuse xUnit/package versions. SQL tests use temporary SQLite; provider tests use controlled HTTP responses; HTTP tests host the actual API.
- After focused tests pass, run `dotnet build services/Ballastlane.slnx` and `dotnet test services/Ballastlane.slnx`. Fix regressions before completion. Never weaken acceptance criteria to pass tests.
- Mark each task complete only with changed paths, commands/results, and limitations recorded below it. Review for security, architecture, unrelated changes, and secrets. An external blocker must be recorded; continue only tasks with satisfied dependencies.
- Do not commit/push, reset user data, or restart the running Auth service as part of these tasks. No live provider credentials are needed for automated tests.

## Order

Follow numeric order by default. Check a task only after its acceptance criteria pass and completion evidence is recorded.

- [x] MW-00 — Confirm contract
- [x] MW-01 — Host, JWT, HTTP test harness
- [x] MW-02 — Domain rules
- [x] MW-03 — SQLite persistence
- [x] MW-04 — Add entry slice
- [x] MW-05 — List entries slice
- [x] MW-06 — Update entry slice
- [x] MW-07 — Delete entry slice
- [x] MW-08 — OMDb adapter
- [x] MW-09 — Search slice
- [x] MW-10 — Complete flows and runbook

| Task | Dependencies | Stories |
| --- | --- | --- |
| MW-00 Confirm contract | None | US-03–08 |
| MW-01 Host, JWT, HTTP test harness | MW-00 | All |
| MW-02 Domain rules | MW-00 | US-04–08 |
| MW-03 SQLite persistence | MW-02 | US-04–08 |
| MW-04 Add entry slice | MW-01, MW-03 | US-04, US-05 |
| MW-05 List entries slice | MW-04 | US-06 |
| MW-06 Update entry slice | MW-05 | US-07 |
| MW-07 Delete entry slice | MW-05 | US-08 |
| MW-08 OMDb adapter | MW-00, MW-01 | US-03 |
| MW-09 Search slice | MW-08 | US-03 |
| MW-10 Complete flows and runbook | MW-06, MW-07, MW-09 | All |

## MW-00 — Confirm contract

**Status: Complete.** The user accepted the reviewed defaults and detailed contract with "go ahead." No further product review gate is required for the remaining tasks.

**Completion evidence:** Reviewed US-03 through US-08 against all ten decision categories. Search maps to MW-08/09, both add paths to MW-04, list to MW-05, update to MW-06, and delete to MW-07. Foundation/completion tasks cover ownership, persistence, offline CRUD, architecture, and tests. Updated this contract, user-stories.md, and decision-options.md. Verified links, tracking, and removal of stale unresolved-contract wording. Runtime tests are unnecessary for this documentation task. MovieWatchlist implementation remains pending.

## MW-01 — Host, JWT, and HTTP test harness

**Status: Complete.** Extend the existing Api composition with JWT validation, required configuration, protected route groups, generic exception handling, and consistent Problem Details. Add an isolated hosted test fixture with temporary configuration/files and test-only JWT generation. Use a test-only protected route for initial middleware tests; later tasks verify real endpoints. No live Auth dependency.

**Proof:** Valid token succeeds. Missing/malformed/expired/not-yet-valid/wrong-key/wrong-algorithm/wrong-issuer/wrong-audience/missing-expiration tokens fail with 401. Cover missing, duplicate, invalid, and empty-UUID subjects. Invalid settings fail startup without secret output. Missing OMDb key does not prevent startup. Domain/Application remain framework-independent.

**Completion evidence (2026-11-29):** Updated MovieWatchlist Api `Program.cs` and its project file; added `Auth/JwtSettings.cs` and `Auth/DependencyInjection.cs`. API-owned JWT validation checks HS256, signature, issuer, audience, lifetime/expiration, 30-second skew, and exactly one nonempty UUID subject. Required configuration fails with sanitized messages. Protected groups and fallback authorization cover future routes; native exception/status-code middleware returns safe Problem Details. Added the test project hosting package plus `WatchlistFactory.cs`, `TestRoutes.cs`, and `HostTests.cs`. The fixture uses isolated configuration, a unique temporary database path, ephemeral data protection, and test-only routes/tokens without modifying process environment or contacting Auth/OMDb. Observed all 21 tests fail against the original empty host, then pass after implementation. `dotnet test services/MovieWatchlist/tests/Ballastlane.MovieWatchlist.Tests --nologo`: 21 passed. `dotnet build services/Ballastlane.slnx --nologo`: passed, zero warnings/errors. `dotnet test services/Ballastlane.slnx --nologo`: 21 MovieWatchlist + 13 Auth tests passed. `git diff --check`: passed. Reviewed framework-independent Domain/Application projects and absence of cross-service references or committed secrets. Limitations: database schema/file validation remains MW-03; real routes and field-keyed validation remain their slices; live Auth-token smoke remains MW-10. Test runner emits an existing Test SDK artifact-directory fallback notice. No Auth restart, data reset, or commit performed.

## MW-02 — Domain rules

**Status: Complete.** Add `WatchlistEntry` and status representation in Domain. Centralize title normalization, required identities, IMDb ID and status rules. Support creation, rehydration, and title/status update while preserving immutable fields. Application maps domain validation to outcomes; endpoints do not duplicate rules.

**Proof:** Test null/empty/whitespace title; lengths 1/200/201 after trimming; case/internal-space preservation; both statuses and invalid status; UUIDs and IMDb ID boundaries/prefix/non-ASCII digits/whitespace/null/empty. Invalid updates leave state unchanged; valid updates preserve ID/owner/IMDb ID/creation time.

**Completion evidence (2026-11-29):** Added Domain `WatchlistEntry.cs` and `WatchlistStatus.cs`, and test `WatchlistEntryTests.cs`. Creation defaults to planned; rehydration validates the same invariants. Nonempty UUIDs and creation time are required; timestamps normalize to UTC. Title/IMDb validators and exact status constants are reusable by later slices. Title/status updates validate both fields before changing either; identity, owner, IMDb ID, and creation time have no setters. Standard `ArgumentException.ParamName` identifies invalid fields for application outcome mapping. Observed focused tests fail to compile before the domain types existed. `dotnet test services/MovieWatchlist/tests/Ballastlane.MovieWatchlist.Tests --filter FullyQualifiedName~WatchlistEntryTests --nologo`: 32 passed. `dotnet build services/Ballastlane.slnx --nologo`: passed with zero warnings/errors. `dotnet test services/Ballastlane.slnx --nologo`: 53 MovieWatchlist + 13 Auth passed. `git diff --check`: passed (existing line-ending notices only). Reviewed framework independence, immutable fields, and absence of new dependencies/secrets. Limitations: persistence and application/HTTP validation mapping belong to MW-03 onward; no later task implemented. Existing Test SDK artifact-directory notice remains.

## MW-03 — SQLite persistence

**Status: Complete.** Add the narrow Application repository port and Infrastructure implementation for insert, owner-scoped list/update/delete. Add initialization and wire it into startup. Updates/deletes use both owner and entry ID in SQL, never an unscoped write after a permission check. Translate only the known unique IMDb constraint to duplicate; retain unrelated failures. Return updated data within the mutation operation rather than a separate unscoped read.

**Proof:** Real temporary-file tests cover initialization twice, schema constraints, unrelated-table preservation, reopen/round-trip, ordering ties, SQL-like titles, same IMDb ID across owners, repeated manual titles, and concurrent duplicate inserts leaving one row. Unknown/other-owner mutations affect zero rows. Invalid writes leave data unchanged; unrelated errors are not conflicts. Fresh schema has no Users table; incompatible schema fails without data loss. Dispose and remove only test-owned files.

**Completion evidence:** Added `Application/Ports/Watchlist/IWatchlistRepository.cs`, Infrastructure `Persistence/SqliteDatabase.cs`, `Persistence/SqliteWatchlistRepository.cs`, and `DependencyInjection.cs`; updated the Infrastructure project dependencies and API startup; added `tests/Ballastlane.MovieWatchlist.Tests/PersistenceTests.cs`. Repository writes use owner/entry predicates, atomic `UPDATE RETURNING`, and targeted SQLite `ON CONFLICT` for only the IMDb uniqueness rule. Initialization checks owned table/index definitions inside a transaction, preserves unrelated tables and incompatible data, and rejects Auth databases using schema metadata without reading Users. Configuration requires an ordinary on-disk file path (memory/URI sources rejected). Observed focused tests fail before implementation. Final focused persistence tests: 17/17 passed; `dotnet build services/Ballastlane.slnx`: zero warnings/errors; `dotnet test services/Ballastlane.slnx`: 70 MovieWatchlist and 13 Auth tests passed; `git diff --check` passed. Covered repeat initialization, reopened persistence, ordering ties, owner isolation, SQL-like titles, concurrent duplicates, manual duplicates, unrelated unique/SQL errors, constraints, mutation immutability, and incompatible-schema rollback. No user data reset, cross-service references, secrets, or Auth process changes. **Limitations:** compatibility uses whitespace-normalized owned SQL definitions; equivalent hand-authored schemas can be rejected and require an explicit future migration. Later HTTP slices and live Auth smoke remain assigned to later tasks.
## MW-04 — Add entry slice

**Status: Complete.** Implement `AddWatchlistEntryUseCase`, local DI, and endpoint for both manual and imported entries. Owner comes only from validated context. Validate, generate ID/time, insert, and map 201/400/409. No provider dependency.

**Proof:** Application/HTTP tests cover both entry paths, planned default, normalized title, exact response fields, null IMDb ID, invalid input with no write, and duplicates. Submitted owner/ID/status cannot override server values. Missing/invalid JWT fails. With no provider key and an outbound handler that fails if called, both add paths succeed. Concurrent same-owner IMDb additions yield one 201 and one 409.

**Completion evidence (2026-11-29):** Verified existing slice files: `Application/UseCases/AddWatchlistEntry/{AddWatchlistEntryUseCase.cs,DependencyInjection.cs,Request.cs,Result.cs}`, `Api/Responses/WatchlistEntryResponse.cs`, `Api/UseCases/AddWatchlistEntry/AddWatchlistEntryEndpoint.cs`, `Api/Program.cs`, and tests `AddWatchlistEntryUseCaseTests.cs`, `AddWatchlistEntryTests.cs`, `RecordingEntries.cs`, and `RejectOutboundHandler.cs`. Verified owner comes strictly from validated JWT `sub`, submitted `id`/`ownerId`/`status`/`createdAt` cannot override server values, invalid input/JSON returns 400 Problem Details without persisting, concurrent duplicate IMDb IDs yield one 201 and one 409 Problem Details while repeated manual titles succeed, and both paths work offline without OMDb key or outbound HTTP calls. `dotnet test services/MovieWatchlist/tests/Ballastlane.MovieWatchlist.Tests --filter "FullyQualifiedName~AddWatchlistEntry" --nologo`: 15 passed. `dotnet build services/Ballastlane.slnx --nologo`: 0 warnings, 0 errors. `dotnet test services/Ballastlane.slnx --nologo`: 85 MovieWatchlist + 13 Auth passed. `git diff --check`: passed (existing line-ending notices only). Limitations: list/update/delete/search endpoints remain MW-05 through MW-09.

## MW-05 — List entries slice

**Status: Complete.** Implement `ListWatchlistEntriesUseCase`, local DI, and endpoint. Read only the authenticated owner's persisted data, in defined order and response shape. No Auth lookup or provider call.

**Proof:** Empty collection; manual/imported entries together; deterministic ordering including ties; two owners with disjoint results. Query/body identity cannot alter scope. Missing/invalid tokens fail. Reopening database/host preserves entries and works with OMDb disabled.

**Completion evidence (2026-11-29):** Added `Application/UseCases/ListWatchlistEntries/{ListWatchlistEntriesUseCase.cs,DependencyInjection.cs}`, `Api/UseCases/ListWatchlistEntries/ListWatchlistEntriesEndpoint.cs`, updated `Api/Program.cs`, extended `RecordingEntries.cs`, and added `ListWatchlistEntriesUseCaseTests.cs` and `ListWatchlistEntriesTests.cs`. Observed HTTP list tests fail with 405 Method Not Allowed before implementing the endpoint, then pass after implementation. Verified empty array response, manual and imported entries together with exact public fields `{id,title,status,imdbId}`, deterministic `CreatedAt` then `Id` tie-breaking order, two-owner disjoint isolation, query/body identity parameters unable to alter scope, 401 on missing/invalid JWT, and host/database reopening offline with OMDb disabled and outbound calls rejected. `dotnet test services/MovieWatchlist/tests/Ballastlane.MovieWatchlist.Tests --filter "FullyQualifiedName~ListWatchlistEntries" --nologo`: 6 passed. `dotnet build services/Ballastlane.slnx --nologo`: 0 warnings, 0 errors. `dotnet test services/Ballastlane.slnx --nologo`: 91 MovieWatchlist + 13 Auth passed. `git diff --check`: passed. Limitations: update/delete/search endpoints remain MW-06 through MW-09.

## MW-06 — Update entry slice

**Status: Complete.** Implement `UpdateWatchlistEntryUseCase`, local DI, and PUT endpoint. Validate required title/status before an atomic owner-scoped update. Preserve immutable values and return the updated representation. Unknown/other-owner IDs use identical 404 responses.

**Proof:** Both status transitions, same-state update, title normalization, missing/invalid fields, invalid UUID, unknown ID, and another owner's entry. Invalid/unauthorized requests leave data unchanged; successful updates appear in list. Submitted immutable fields cannot change them. Cover JWT failures, offline provider behavior, and last successful write semantics.

**Completion evidence (2026-11-29):** Added `Application/UseCases/UpdateWatchlistEntry/{Request.cs,Result.cs,UpdateWatchlistEntryUseCase.cs,DependencyInjection.cs}`, `Api/UseCases/UpdateWatchlistEntry/UpdateWatchlistEntryEndpoint.cs`, updated `Api/Program.cs`, and added `UpdateWatchlistEntryUseCaseTests.cs` and `UpdateWatchlistEntryTests.cs`. Observed focused HTTP update tests fail before implementing the endpoint, then pass after implementation. Verified both status transitions (`planned` ↔ `watched`), same-state updates, title normalization, missing/invalid fields (including combined `title` + `status` validation errors) and malformed JSON leaving data unchanged, invalid/empty route UUID returning 400 Problem Details, unknown and other-owner IDs returning identical 404 Problem Details (excluding per-request `traceId`) while leaving victim data intact, immutable fields (`id`, `ownerId`, `imdbId`, `createdAt`) preserved even when submitted, 401 on missing/invalid JWT, offline operation without OMDb key/calls, and concurrent last-successful-write-wins without tearing. `dotnet test services/MovieWatchlist/tests/Ballastlane.MovieWatchlist.Tests --filter "FullyQualifiedName~UpdateWatchlistEntry" --nologo`: 20 passed. `dotnet build services/Ballastlane.slnx --nologo`: 0 warnings, 0 errors. `dotnet test services/Ballastlane.slnx --nologo`: 111 MovieWatchlist + 13 Auth passed. `git diff --check`: passed. Limitations: delete and search slices remain MW-07 through MW-09.

## MW-07 — Delete entry slice

**Status: Complete.** Implement `DeleteWatchlistEntryUseCase`, local DI, and DELETE endpoint. Map owner-scoped affected-row count to 204/404; no provider dependency.

**Proof:** Own entry disappears from list with empty 204 response; repeated deletion returns 404; malformed UUID returns 400. Unknown/other-owner responses match and victim data stays intact. Missing/invalid tokens fail. Other entries remain unchanged. Concurrent deletion yields one 204 and one 404. Works without OMDb.

**Completion evidence (2026-11-29):** Added `Application/UseCases/DeleteWatchlistEntry/{DeleteWatchlistEntryUseCase.cs,DependencyInjection.cs}`, `Api/UseCases/DeleteWatchlistEntry/DeleteWatchlistEntryEndpoint.cs`, updated `Api/Program.cs`, and added `DeleteWatchlistEntryUseCaseTests.cs` and `DeleteWatchlistEntryTests.cs`. Observed focused HTTP delete tests fail with 405 Method Not Allowed before implementing the endpoint, then pass after implementation. Verified own entry deletion returns 204 with empty body and removes it from list while leaving other entries intact, repeated deletion returns 404 Problem Details, malformed/empty route UUID returns 400 ValidationProblem, unknown and other-owner deletes return identical 404 Problem Details (excluding per-request `traceId`) while keeping victim data intact, missing/invalid JWT returns 401 without deleting, concurrent deletions yield one 204 and one 404, and deletion works offline without OMDb key or outbound calls. `dotnet test services/MovieWatchlist/tests/Ballastlane.MovieWatchlist.Tests --filter "FullyQualifiedName~DeleteWatchlistEntry" --nologo`: 9 passed. `dotnet build services/Ballastlane.slnx --nologo`: 0 warnings, 0 errors. `dotnet test services/Ballastlane.slnx --nologo`: 120 MovieWatchlist + 13 Auth passed. `git diff --check`: passed. Limitations: OMDb adapter and search slice remain MW-08 and MW-09.

## MW-08 — OMDb adapter

**Status: Complete.** Define a minimal Application search-provider port/result/failure model. Implement HttpClient/configuration/mapping in Infrastructure and register through `DependencyInjection`. Keep provider HTTP DTOs out of Domain/Application. Apply the contract's timeout, cancellation, sanitization, and log redaction.

**Proof:** Fake HTTP handler verifies query encoding, movie filter, page, matches, no matches, total parsing, invalid metadata, malformed JSON, missing fields, credential/quota/429 errors, unknown errors, HTTP failures, timeout, and cancellation. Missing key sends no request. Capture logs and assert a sentinel key/full credential-bearing URL never appears. Tests use no network and simulate timeouts without waiting 10 seconds.

**Completion evidence (2026-11-29):** Added Application port/model files `Application/Ports/Movies/{IMovieSearchProvider.cs,MovieSearchItem.cs,MovieSearchFailure.cs,MovieSearchResult.cs}`, Infrastructure files `Infrastructure/Movies/{OmdbSettings.cs,OmdbMovieSearchProvider.cs,DependencyInjection.cs}`, updated `Infrastructure/DependencyInjection.cs` and `Infrastructure.csproj` (`Microsoft.Extensions.Http` 10.0.0), and added test helpers `StubHttpMessageHandler.cs`, `CapturingLogger.cs`, `NullScope.cs`, `CapturingLoggerProvider.cs`, and `OmdbMovieSearchProviderTests.cs`. Observed focused tests fail to compile before Infrastructure implementation, then pass after implementation. Verified URL encoding, `type=movie`, `page`, match mapping (only title/IMDb ID), explicit movie-not-found mapping to empty success with `totalResults=0`, nonnegative integer `totalResults` parsing, strict Domain validation failing entire response with `BadGateway` (502) on any invalid/missing upstream field or overlong title, malformed JSON/HTTP failures/unknown OMDb errors mapping to `BadGateway`, missing key/429/401/403/credential/quota errors mapping to `ServiceUnavailable` (503) with zero requests when key is absent, 50ms simulated timeout mapping to `Timeout` (504) with 10s fixed production timeout, client cancellation propagating as `OperationCanceledException`, and `RemoveAllLoggers()` + sanitized warnings ensuring sentinel key and credential-bearing URLs never appear in captured `Trace`-level logs or scopes. `dotnet test services/MovieWatchlist/tests/Ballastlane.MovieWatchlist.Tests --filter "FullyQualifiedName~OmdbMovieSearchProviderTests" --nologo`: 36 passed. `dotnet build services/Ballastlane.slnx --nologo`: 0 warnings, 0 errors. `dotnet test services/Ballastlane.slnx --nologo`: 156 MovieWatchlist + 13 Auth passed. `git diff --check`: passed. Limitations: search HTTP endpoint and use case remain MW-09.

## MW-09 — Search slice

**Status: Complete.** Implement `SearchMoviesUseCase`, local DI, and GET endpoint. Validate query/page before provider invocation, propagate cancellation, and map success/errors to the contract. Search never persists watchlist data.

**Proof:** Trimmed query; missing/blank/overlong title; nonnumeric/out-of-range/default page; results and empty results; each 502/503/504 outcome. Invalid input/auth never invokes provider. Search leaves watchlists unchanged. Missing key returns 503 while CRUD still works. No raw provider errors/secrets in responses.

**Completion evidence (2026-11-29):** Added `Application/UseCases/SearchMovies/{Request.cs,Result.cs,SearchMoviesUseCase.cs,DependencyInjection.cs}`, `Api/Responses/{MovieSearchItemResponse.cs,MovieSearchResponse.cs}`, `Api/UseCases/SearchMovies/SearchMoviesEndpoint.cs`, updated `Api/Program.cs`, and added `RecordingMovieSearchProvider.cs`, `SearchMoviesUseCaseTests.cs`, and `SearchMoviesTests.cs`. Observed focused HTTP search tests fail with 404 NotFound before implementing the endpoint, then pass after implementation. Verified trimmed title query, default page 1 and 1–100 boundaries, missing/blank/overlong title and empty/nonnumeric/out-of-range page returning 400 ValidationProblem without invoking the provider, missing/invalid JWT returning 401 without invoking the provider, exact `{items:[{title,imdbId}],page,totalResults}` response for matches and empty results, 502/503/504 Problem Details without raw provider errors or secrets, client cancellation propagation, search leaving watchlists unchanged, and missing OMDb key returning 503 for search while full watchlist CRUD works offline. `dotnet test services/MovieWatchlist/tests/Ballastlane.MovieWatchlist.Tests --filter "FullyQualifiedName~SearchMovies" --nologo`: 31 passed. `dotnet build services/Ballastlane.slnx --nologo`: 0 warnings, 0 errors. `dotnet test services/Ballastlane.slnx --nologo`: 187 MovieWatchlist + 13 Auth passed. `git diff --check`: passed. Limitations: end-to-end flows, HTTP file, runbook, and Auth-token smoke flow remain MW-10.

## MW-10 — Complete flows and runbook

**Status: Complete.** Add end-to-end tests with temporary SQLite, contract-compatible JWTs, and controlled provider responses: search → add → list → update → delete, plus manual flow without OMDb. Use two users to prove isolation throughout. Do not add cross-service references for tests.

Add `Ballastlane.MovieWatchlist.Api.http` inside the API project with all routes, base URL/token variables, captured entry ID, and manual/imported examples. No real secrets or explicit solution item. Update README with separate local port (5269), separate SQLite file, JWT settings matching Auth, optional `Omdb__ApiKey`, startup/test commands, and obtaining a token from Auth. Do not regenerate the running Auth signing key.

**Proof:** End-to-end tests verify successful flows, attempted access to another user's entries, identical not-found responses, and unchanged victim data. Full solution build/tests pass, including Auth regression tests. Check run commands/HTTP file. Perform and record a local smoke flow with an actual Auth-issued token, or record its exact blocker; synthetic tokens alone do not prove this check. Review for secrets, cross-service references, unwanted data files, and handler bodies in Program. Complete only when every task has recorded evidence.

**Completion evidence (2026-11-29):** Added `tests/Ballastlane.MovieWatchlist.Tests/WatchlistEndToEndFlowTests.cs`, `src/Ballastlane.MovieWatchlist.Api/Ballastlane.MovieWatchlist.Api.http` (not added to `Ballastlane.slnx`), `src/Ballastlane.MovieWatchlist.Api/Properties/launchSettings.json` (port `5269`), and updated `README.md` with port `5269`, separate SQLite database, matching JWT settings without regenerating a running Auth key, optional `Omdb__ApiKey`, startup/test commands, Auth token steps, HTTP file usage, and the no-pagination list limit. Verified `dotnet build services/Ballastlane.slnx --nologo`: 0 warnings, 0 errors; `dotnet test services/Ballastlane.slnx --nologo`: 189 MovieWatchlist + 13 Auth passed; `git diff --check`: passed. Executed an isolated live local smoke flow spawning ephemeral `Ballastlane.Auth.Api` (`127.0.0.1:5298`) and `Ballastlane.MovieWatchlist.Api` (`127.0.0.1:5299`) instances with temporary SQLite databases and an ephemeral signing key (leaving the user's running Auth instance on port `5268` and `ballastlane.db` completely untouched): Auth `POST /api/auth/register` (201) → `POST /api/auth/login` (200, real Auth-issued JWT) → MovieWatchlist `GET /api/movies/search` without `Omdb__ApiKey` (503) → `POST /api/watchlist` manual (201) → `POST /api/watchlist` imported (201) → `GET /api/watchlist` (200, count 2) → `PUT /api/watchlist/{id}` (200, `watched`, preserved `imdbId`) → `DELETE /api/watchlist/{id}` (204) → `GET /api/watchlist` (200, count 1), then stopped both temporary processes and removed both temporary DB files. Audited `.csproj` files, `Program.cs`, and `git status`: zero cross-service references, zero handler bodies in `Program.cs`, zero committed secrets, zero unwanted database files, and no git commit/push performed. Limitations: live external OMDb HTTP search was not executed against omdbapi.com because no live OMDb API key is configured in the workspace; all OMDb protocol paths are verified through controlled HTTP handler tests.
