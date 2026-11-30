# Movie Watchlist User Stories

These stories describe the selected movie-watchlist product in [decision-options.md](decision-options.md). Their accepted implementation contract is in [movie-watchlist-api-tasks.md](movie-watchlist-api-tasks.md); they do not add requirements for the separate task-management GenAI exercise.

## Actors and boundaries

- **Visitor:** A person who has not authenticated.
- **Registered user:** A person with an account who can authenticate and manage their own watchlist.
- **OMDb:** The external movie search provider called by the server.
- **AuthApi:** The separate Minimal API host that creates users, authenticates credentials, and issues JWTs.
- **MovieWatchlistApi:** The Minimal API host that searches OMDb and provides watchlist operations. It validates AuthApi JWTs for movie search and all watchlist operations.

The current implementation covers AuthApi only. Movie/watchlist stories describe future product API work; AuthApi owns only accounts and authentication, with no product tables or repositories. MovieWatchlistApi owns watchlist entities and persistence and does not read the Auth database. The services share a JWT contract, not domain types, repositories, or project references. In the future product flow, the browser/client calls the backend and never receives the OMDb key or calls OMDb directly.

## Stories

### US-01 — Create an account (implemented in AuthApi)

**As a** visitor, **I want** to register an account, **so that** I can have a watchlist associated with my identity.

AuthApi implements `POST /api/auth/register`, email uniqueness, input validation, and secure password storage. Its authoritative acceptance contract is in [auth-api-spec.md](auth-api-spec.md). This is a prerequisite, not MovieWatchlistApi implementation work.

### US-02 — Sign in and receive an access token (implemented in AuthApi)

**As a** registered user, **I want** to sign in, **so that** I can access my own watchlist.

AuthApi implements `POST /api/auth/login` and issues a signed JWT with the user's UUID in `sub`. Invalid credentials return a generic authentication failure. Claims, signing, lifetime, and configuration are defined in [auth-api-spec.md](auth-api-spec.md). MovieWatchlistApi consumes this contract; it does not verify passwords or issue tokens.

## MovieWatchlistApi backlog (not implemented)

### US-03 — Search the movie catalog

**As a** registered user, **I want** to search for movies by title, **so that** I can find a movie to add to my watchlist.

**Acceptance criteria**

1. MovieWatchlistApi provides an authenticated movie-search operation that accepts a nonblank title query and calls OMDb from the server. Invalid input is rejected before calling OMDb.
2. Search returns `{items:[{title,imdbId}],page,totalResults}`. Page defaults to 1 and must be between 1 and 100. Title is trimmed and must contain between 1 and 200 .NET string characters.
3. The client does not need an OMDb key; the key stays server-side and is not written into logs.
4. If the OMDb key is absent, search returns a clear service/configuration error. This does not prevent account operations or manual watchlist entry.
5. If OMDb is unavailable, times out, or returns an error, MovieWatchlistApi returns a clear, appropriately mapped error rather than treating the failure as an empty successful search.
6. A valid search with no matching movies returns a successful empty result. This is distinct from a provider failure.
7. A search result can be selected for addition with its OMDb/IMDb identifier. Search itself does not bulk-import catalog results or create watchlist records.

### US-04 — Add an OMDb search result

**As a** signed-in user, **I want** to add a movie I found through search, **so that** it appears in my personal watchlist.

**Acceptance criteria**

1. MovieWatchlistApi accepts an authenticated add operation for a selected movie result.
2. The persisted entry uses the same watchlist record shape as an entry added manually.
3. The entry stores the authenticated user's ownership, its display title, and the OMDb/IMDb identifier for the selected result.
4. The operation does not trust a user ID supplied by the client to determine ownership; ownership comes from the validated JWT `sub`. Client-supplied movie data remains untrusted and must be validated before persistence.
5. New entries start `planned`. Trim title and require between 1 and 200 .NET string characters. IMDb ID must be lowercase `tt` followed by 7 to 10 ASCII digits. No extra metadata is copied. Repeated IMDb IDs for the same owner return `409`; different owners may track the same movie.
6. A missing OMDb key or unavailable OMDb service does not prevent adding a result when the client already has the result data; adding the supplied result does not call OMDb.

### US-05 — Add a movie manually

**As a** signed-in user, **I want** to add a movie by entering its title, **so that** I can track movies that are not available through search or when OMDb is unavailable.

**Acceptance criteria**

1. MovieWatchlistApi accepts an authenticated manual-add operation whose required input is a title.
2. A missing, empty, or whitespace-only title is rejected without creating an entry. Trim surrounding whitespace and require between 1 and 200 .NET string characters, preserving case and internal whitespace.
3. The new entry uses the same watchlist record shape and ownership rules as an OMDb-added entry.
4. The OMDb/IMDb identifier is absent for a manual entry.
5. Manual addition does not call OMDb and succeeds without an OMDb key or provider availability.
6. Manual entries start `planned`, accept no extra movie metadata, and allow repeated titles. IMDb ID is omitted or null; an empty string is invalid.

### US-06 — View my watchlist

**As a** signed-in user, **I want** to view my watchlist, **so that** I can see the movies I am tracking and their statuses.

**Acceptance criteria**

1. MovieWatchlistApi provides an authenticated operation to retrieve the caller's watchlist entries.
2. Each returned entry contains only `id`, `title`, `status`, and nullable `imdbId`. Return all entries ordered by creation time ascending, then ID ascending, without pagination in this version.
3. The response contains only entries owned by the authenticated user, including when another user's entries exist in the same SQLite database.
4. An unauthenticated request is rejected; a client cannot obtain another user's entries by supplying or changing a user identifier.
5. Empty watchlists are represented as a successful empty collection.
6. Both manual and OMDb-added entries are returned from persisted data without an OMDb call, including when its key is missing or its service is unavailable.

### US-07 — Update one of my watchlist entries

**As a** signed-in user, **I want** to update an entry in my watchlist, **so that** its stored information reflects what I want to track.

**Acceptance criteria**

1. MovieWatchlistApi provides an authenticated update operation addressed by the entry's stable identifier.
2. Updates require title and status. Title follows add validation; status is exactly `planned` or `watched`, with either transition and same-state updates allowed. IMDb ID and creation time remain immutable. Concurrent updates use last successful write wins.
3. The update succeeds only for an entry owned by the authenticated user.
4. An entry owned by a different user cannot be read or modified through this operation; unknown and other-owner entries return identical `404` responses.
5. Invalid input does not partially modify the stored entry. Ownership and the stable entry identifier cannot be changed.
6. A successful update is visible on the next watchlist retrieval and does not require OMDb.

### US-08 — Remove one of my watchlist entries

**As a** signed-in user, **I want** to remove an entry from my watchlist, **so that** I can stop tracking that movie.

**Acceptance criteria**

1. MovieWatchlistApi provides an authenticated delete operation addressed by the entry's stable identifier.
2. The operation removes only an entry owned by the authenticated user.
3. A user cannot delete another user's entry by guessing its identifier.
4. Unknown, non-owned, and already-deleted identifiers return identical `404` responses. Successful deletion returns `204` with no body.
5. A successfully deleted entry is absent from subsequent watchlist retrievals; other entries remain unchanged. Deletion does not require OMDb.

## Cross-cutting acceptance criteria

- Search and all watchlist operations require a valid AuthApi JWT. Missing, expired, tampered, wrong-issuer, or wrong-audience tokens are rejected with `401`; tokens without a valid user UUID in `sub` cannot access protected operations.
- MovieWatchlistApi validates tokens locally against the Auth contract. It does not call AuthApi or query its database for each request; an AuthApi outage does not prevent use of an otherwise valid, unexpired token.
- Ownership comes only from the validated `sub` and is enforced in the application/data path. Requests cannot override ownership. Updates and deletes scope their database operations to both entry ID and owner ID.
- Successful mutations persist across API restarts. Invalid requests and failed writes cannot leave partial changes. Watchlist data uses its own SQLite schema and direct parameterized SQL through Microsoft.Data.Sqlite; no Entity Framework, Dapper, or Mediator.
- Missing OMDb configuration must not prevent MovieWatchlistApi from starting or serving watchlist operations. Provider errors and logs must not expose API keys, bearer tokens, or internal exception details.
- Each service owns its Domain, Application, Infrastructure, and Api layers; dependencies point inward. Watchlist entities belong in `Ballastlane.MovieWatchlist.Domain`.
- Application slices use `Application/UseCases/<UseCaseName>/<UseCaseName>UseCase.cs`, with a local `DependencyInjection.cs` registering the handler through `Add<UseCaseName>UseCase`. Each class, record, and interface has its own file.
- HTTP slices use `Api/UseCases/<UseCaseName>/<UseCaseName>Endpoint.cs` and `Map<UseCaseName>Endpoint`. `Program.cs` handles startup and composition, not endpoint handler bodies.
- MovieWatchlist tests cover application validation, SQLite persistence, HTTP contracts, token validation, and isolation between at least two users. Include attempted updates/deletes of another user's entries, empty lists, and invalid input leaving stored data unchanged.
- Provider tests use controlled responses for matches, no matches, errors, malformed responses, and timeouts. Tests prove manual and existing-watchlist operations work without an OMDb key or network access. Routine automated tests must not require a live provider account.
- Frontend implementation, the separate task-management GenAI exercise, deployment, catalog mirroring, and new authentication features are outside these stories.

## Accepted implementation decisions

MW-00 is complete. The user accepted the [implementation contract](movie-watchlist-api-tasks.md#accepted-implementation-contract), defining routes, request/response shapes, validation, statuses, duplicates, updates, ordering, provider failure mapping, and persistence.

Search uses a 10-second upstream timeout. Missing key, credential/quota failures, and upstream HTTP 429 return `503`; timeout returns `504`; other provider failures or malformed responses return `502`. Explicit movie-not-found returns an empty successful result. CRUD does not depend on OMDb.

Persistence uses a separate SQLite file, idempotent schema creation, and no seed data or destructive resets. Invalid input returns `400` Problem Details. The backlog contains the full contract and verification requirements.

Auth remains defined in [auth-api-spec.md](auth-api-spec.md). Preserve US-03 through US-08 as traceability IDs for tasks and tests.
