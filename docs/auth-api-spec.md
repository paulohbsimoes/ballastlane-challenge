# Auth API specification

**Status:** Auth-only implementation. `AuthApi` is an ASP.NET Core Minimal API host for account registration, login, JWT issuance, and the current authenticated account. It follows the agreed Clean Architecture, vertical-slice, layering, direct-SQL, and test-first practices. The product API is separate future work.

The ordered, independently verifiable implementation backlog is [auth-api-tasks.md](auth-api-tasks.md).

The shared solution is `services/Ballastlane.slnx`, with projects grouped by service. Auth code lives under `services/Auth/`; projects and root namespaces use `Ballastlane.Auth.Api`, `Ballastlane.Auth.Application`, `Ballastlane.Auth.Domain`, `Ballastlane.Auth.Infrastructure`, and `Ballastlane.Auth.Tests`. MovieWatchlist code lives under `services/MovieWatchlist/` with corresponding `Ballastlane.MovieWatchlist.*` names. Neither service references the other's projects or shares domain models; solution grouping is only for tooling.

## Scope and invariants

- AuthApi creates accounts and issues access tokens. It does not own watchlist operations.
- Keep the HTTP host thin: endpoint mapping binds/validates transport input, invokes one application use case, and maps its result to HTTP. Business rules do not live in endpoint handlers.
- Place each HTTP slice in `services/Auth/src/Ballastlane.Auth.Api/UseCases/<UseCaseName>/<UseCaseName>Endpoint.cs`. Its `Map<UseCaseName>Endpoint` extension owns the route, authorization metadata, and HTTP result mapping. `Program.cs` handles startup and calls these extensions on the `/api/auth` group; Application contains no HTTP handlers.
- Organize application behavior by vertical slice (`RegisterUser`, `Login`, `GetCurrentUser`), with each use case owning its input, execution, and result. Do not add a mediator or a generic service layer.
- Name each handler `<UseCaseName>UseCase` and place its scoped registration in a `DependencyInjection.cs` in the same use-case folder. The host calls `Add<UseCaseName>UseCase` to register it. All DI registration extension classes are named `DependencyInjection` in a matching file within their own namespace. Application uses `Microsoft.Extensions.DependencyInjection.Abstractions` for these extensions; it still has no dependency on Infrastructure or the host.
- Preserve dependency direction: `Domain` has no project dependencies; `Application` depends on `Domain` and defines the ports its use cases need; `Infrastructure` implements persistence and security ports; `AuthApi` composes dependencies and maps HTTP. These projects contain only auth responsibilities. Project references point inward, never from Domain/Application to Infrastructure or the host.
- Put account invariants in Domain, orchestration and application validation in the auth slices, parameterized SQLite and framework security implementations in Infrastructure, and protocol concerns (routes, status codes, JWT bearer middleware) in AuthApi. Share only genuine cross-feature rules and types; do not duplicate watchlist behavior in AuthApi.
- Use the same TDD workflow as WebApi: add a failing behavior test, implement the smallest passing change, then refactor. No EF, Dapper, or Mediator; use parameterized SQL.
- A user is identified by a unique email address. Store the trimmed, lower-case email as the canonical identity and enforce uniqueness with a SQLite unique constraint; registration races must produce one account only.
- Persist a password hash, never the submitted password. Use ASP.NET Core's `PasswordHasher<TUser>` and its encoded hash format; do not implement password hashing directly.
- AuthApi validates issuer, audience, signature, algorithm, and token lifetime on `/api/auth/me`. Identity comes from the validated `sub` claim, never from a request-supplied user ID. Consumer API integration is outside this implementation.
- HTTPS is required outside local development. Never log request passwords, authorization headers, JWTs, or signing configuration.

## Endpoints

### `POST /api/auth/register`

Anonymous request:

```json
{"email":"person@example.com","password":"a long passphrase"}
```

- Trim and lowercase email for storage; validate as an email address, with a maximum length of 254 characters.
- Password must contain 12–128 characters. Do not trim or otherwise rewrite it.
- Invalid or missing fields return `400 Bad Request` with `application/problem+json`; no user is written.
- On success, write the user and password hash atomically and return `201 Created` with only `{ "id": "<uuid>", "email": "person@example.com" }`.
- If the canonical email already exists, return `409 Conflict` with a generic duplicate-account problem. A unique database constraint is authoritative, including concurrent registrations.

### `POST /api/auth/login`

Anonymous request uses the same `email` and `password` fields. Canonicalize email the same way as registration. On success return `200 OK`:

```json
{"accessToken":"<jwt>","tokenType":"Bearer","expiresIn":900}
```

- Issue a signed JWT with a 15-minute lifetime.
- For unknown email or wrong password, return the same `401 Unauthorized` response and message. Never issue a token on failure.
- Malformed input returns `400 Bad Request`; it must not reveal whether an account exists.

### `GET /api/auth/me`

Requires a valid bearer token. Return `200 OK` with only `{ "id": "<uuid>", "email": "person@example.com" }`, using the validated `sub` claim. Missing or invalid credentials return `401 Unauthorized`. This endpoint demonstrates an authenticated route on AuthApi; registration and login are public routes.

## Access token

- Use JWT bearer tokens signed with `HS256` for this single-host exercise. Load a random secret of at least 32 bytes from deployment configuration/environment; keep it out of source control and fail startup if it is absent or too short.
- Configuration keys are `Auth:Jwt:Issuer`, `Auth:Jwt:Audience`, and base64-encoded `Auth:Jwt:SigningKeyBase64` (environment variables use `Auth__Jwt__Issuer`, `Auth__Jwt__Audience`, and `Auth__Jwt__SigningKeyBase64`). `ConnectionStrings:AppDb` identifies the auth database.
- Set `iss` and `aud` from auth configuration. AuthApi requires exact issuer and audience validation, HS256 signature validation, and expiration validation. Set clock skew explicitly to 30 seconds.
- Include `sub` as the user's UUID string and `email` as the canonical email. Use `sub` for ownership; never authorize by email or a client-supplied identity.
- AuthApi must reject missing, malformed, expired, wrongly signed, or wrong-issuer/audience tokens with `401` on `/api/auth/me`. A valid token without required permission is `403`; this exercise defines no role-based permissions.
- Tokens are stateless. There is no refresh token, logout/revocation endpoint, or password reset in this exercise; a stolen token remains usable until expiry.

## Data and architecture

The auth schema owns only `Users`. Startup must not create product tables or register product repositories. Existing unrelated tables are left intact; scope correction does not authorize data deletion. Use cases live under `services/Auth/src/Ballastlane.Auth.Application/UseCases/<UseCaseName>/`, entities in `Ballastlane.Auth.Domain`, and each type in its own file.

`Users` stores `Id` (UUID primary key), `Email` (canonical, unique), `PasswordHash`, and creation time. Password hashes and emails are never returned together with secrets; user responses contain only `Id` and `Email`. SQLite writes use parameterized SQL and the unique constraint. Auth application rules own normalization, validation, password verification, and token issuance; HTTP mapping stays in AuthApi, and SQL stays in Infrastructure. Password hashing and token creation are behind the narrow Application ports needed by the slices, with ASP.NET Core implementations registered by Infrastructure/composition. Do not create one-implementation abstractions beyond those required to keep Application independent of Infrastructure and testable.

## Required checks

- Registration success persists a verifiable password hash and returns no hash; invalid data writes nothing.
- Duplicate and concurrent duplicate registration leave one row and return conflict.
- Login succeeds for the registered password; wrong password and unknown email have indistinguishable status/body and return no token.
- Validate AuthApi acceptance of a correctly signed token and rejection of expired, malformed, wrong-key, wrong-issuer, and wrong-audience tokens through `/api/auth/me`.
- Assert startup fails when signing configuration is missing or undersized. Keep endpoint tests for the public registration/login routes.
- Test `GetCurrentUser` and the `/api/auth/me` boundary for authenticated and unauthenticated requests.
- Keep coverage at each existing layer: Domain invariants, auth application slices, SQLite repository behavior against a temporary database, and AuthApi HTTP/JWT contracts. Verify that fresh initialization creates only auth tables and that `/me` returns the caller's own account even when another account exists.

## Engineering conventions

AuthApi follows the same engineering practices agreed for the product API: inward dependencies, vertical slices, secret handling, Problem Details, logging/redaction, safe SQLite initialization, formatting, and tests. This does not require sharing product entities, use cases, repositories, schema, or a running product host.

## Deliberate limits

This exercise has no email verification, recovery, refresh/revocation, account lockout, roles, or multi-key signing rotation. Before public deployment, add abuse controls (especially login rate limiting), account recovery, key rotation, and an operational secret-management plan.
