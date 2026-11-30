# Backend decisions and movie watchlist

**Status:** The movie-watchlist product is selected. It will support OMDb search and manual movie entry. Backend platform choices are .NET 10, Minimal APIs, SQLite, product service `MovieWatchlistApi`, and a separate JWT-based `AuthApi`. The accepted contract and backlog are in [movie-watchlist-api-tasks.md](movie-watchlist-api-tasks.md).
**Requirement source:** [challenge.md](challenge.md). The task-management GenAI exercise remains a separate exercise and does not define this product.

## Selected backend direction

| Topic | Current decision |
| --- | --- |
| Runtime | .NET 10 LTS. Microsoft lists support through November 14, 2028 ([official .NET support policy](https://dotnet.microsoft.com/en-us/platform/support/policy)). A .NET 10 SDK is available in the workspace. |
| HTTP style | ASP.NET Core Minimal APIs. |
| Product API | `services/MovieWatchlist/`, with `Ballastlane.MovieWatchlist.*` projects/namespaces grouped in `services/Ballastlane.slnx`. The API is scaffolded; movie features and JWT consumer integration are future work. |
| Authentication API | `services/Auth/`, with `Ballastlane.Auth.*` projects/namespaces grouped in `services/Ballastlane.slnx`. `Ballastlane.Auth.Api` owns registration, login, JWT issuance, and the authenticated account. |
| Persistence | SQLite through `Microsoft.Data.Sqlite`, using direct parameterized SQL. Do not use Entity Framework, Dapper, or Mediator. |
| Architecture shape | One solution at `services/Ballastlane.slnx` groups both services. Each service has its own `.Domain`, `.Application`, `.Infrastructure`, `.Api`, and `.Tests` projects. Project names, assemblies, and root namespaces match. Dependencies point inward within the service; application features are organized as vertical slices. |

**Current implementation boundary:** Auth is implemented; MovieWatchlist has an independent buildable scaffold. Movie features remain future product work. There are no cross-service project references, shared domain entities, or shared-schema requirements. Future integration uses the JWT contract. Sharing a solution does not couple runtime behavior or deployment.

## Product behavior

A signed-in user can search OMDb for a movie and add a result to their watchlist, or add a movie manually without using OMDb. They can then view, update, and remove their own watchlist entries.

Use one watchlist record shape for both paths. It owns the user's status and stores the movie title needed to display the entry. An OMDb/IMDb identifier is optional: it is set for an OMDb result and absent for a manual entry. Manual entry must not call OMDb. The API and manual-add flow must work when the OMDb key is missing or OMDb is unavailable; search should return a clear error in that case.

MW-00 accepted title and optional IMDb ID only, with `planned`/`watched` statuses and `planned` initially. Duplicate IMDb IDs per owner return 409; repeated manual titles are allowed. Release year, synopsis, and poster metadata are excluded. Do not mirror or bulk-import the OMDb catalog.

## Catalog/API options checked

| Option | What it provides | Setup and terms | Fit for this project |
| --- | --- | --- | --- |
| [OMDb API](https://www.omdbapi.com/) | Title/IMDb-ID search and movie details, returned as JSON or XML. | A free key is currently listed with a 1,000-request daily limit. The free-key form appears to ask for email, first and last name, and a short description of the app. OMDb states its content is CC BY-NC 4.0 ([key page](https://www.omdbapi.com/apikey.aspx)). The key is sent as a query parameter. Poster API access is listed as patron-only. | **Selected for live movie search.** Keep the key on the server, redact it from logs, and keep the initial feature to text metadata rather than patron-only posters. Confirm the signup information is acceptable before requesting a key. |
| [TMDB API](https://developer.themoviedb.org/docs/getting-started) | Text search, filtered discovery, lookup by external IDs, detailed movie/TV/person metadata, and images ([search guide](https://developer.themoviedb.org/docs/finding-data)); bearer-token API access. | Requires an account and API key. Free for non-commercial use with required TMDB logo/notice attribution; no SLA. TMDB says respect `429` responses and notes limits can change ([FAQ](https://developer.themoviedb.org/docs/faq), [rate limits](https://developer.themoviedb.org/docs/rate-limiting)). | Considered, then not selected because of its registration friction and attribution requirements. |
| [Wikidata](https://www.wikidata.org/wiki/Wikidata:Data_access/en) | Structured movie facts queryable through a public SPARQL service; structured data is CC0. | No API key for public queries, but clients must construct SPARQL and handle service limits. Wikidata documents a 2026–2027 query-service migration with new endpoint URLs ([service documentation](https://www.wikidata.org/wiki/Wikidata:SPARQL_query_service/en)). | Useful for open-data experiments, but not selected for the live search path. |
| [IMDb data products](https://data.imdb.com/) | Broad metadata and ratings datasets; API/bulk access is offered as licensed products through AWS Data Exchange. | Not a simple free public movie API or drop-in local seed source. | Not selected for the current low-setup project. |

OMDb's documented API supports title search and detail lookup by IMDb ID or title ([API reference](https://www.omdbapi.com/)). Its API key is separate from user JWTs issued by `AuthApi`. Because OMDb places that key in the query string, only the backend should call OMDb and request logs must not retain the full URL.

## Accepted backend contracts

The user accepted the [MovieWatchlist implementation contract](movie-watchlist-api-tasks.md#accepted-implementation-contract) in MW-00. It defines fields, validation, statuses, duplicates, HTTP contracts, ownership, provider failure mapping, schema initialization, architecture, and tests. The [user stories](user-stories.md) reflect these decisions; implementation remains pending.

Auth registration/login and JWT behavior remain defined in [auth-api-spec.md](auth-api-spec.md). Keep secrets out of source control and preserve independent service ownership.

Frontend and GenAI implementation remain outside this backend scope.
