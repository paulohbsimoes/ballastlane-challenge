# Auth API implementation tasks

This backlog turns [auth-api-spec.md](auth-api-spec.md) into ordered tasks suitable for autonomous implementation. Complete tasks in order unless a dependency is explicitly listed. Each task is a change that must be implemented and proven before it is marked done.

**Solution convention:** Both services are grouped in `services/Ballastlane.slnx`. Auth work lives under `services/Auth/`, with `Ballastlane.Auth.*` project and namespace roots; service-relative paths below refer to that directory. MovieWatchlist lives under `services/MovieWatchlist/` with `Ballastlane.MovieWatchlist.*` roots. There are no cross-service project references. Run solution checks with `dotnet test services/Ballastlane.slnx` from the repository root.

**Scope:** AuthApi only: registration, login, token issuance/validation, and the caller's account. Product API hosts, entities, schemas, repositories, and ownership flows belong to a separate backlog. The prior instructions to scaffold WebApi and a watchlist table are superseded.

## Autonomous task completion rule

For every task:

1. Read the task, the auth spec, the existing solution instructions, and the code/tests it touches. Preserve established WebApi conventions and project boundaries.
2. Write or update the smallest tests that express the task's acceptance criteria before changing production code. Run them and confirm a relevant failure where practical.
3. Implement only the task's scope. Run the focused tests, fix failures, and rerun them.
4. Run the full solution test suite and build after the focused tests pass. Fix regressions and rerun both until green.
5. Review the diff for architecture violations, security issues, unrelated changes, and missing tests. Mark done only when the acceptance criteria pass and the repository is left buildable.
6. If blocked by an external dependency, record the exact blocker and continue independent tasks only when their dependencies permit it. Do not silently weaken a requirement or change a public contract.

Use the SDK and test framework already established by the solution. If none exists, use .NET 10, xUnit, `Microsoft.Data.Sqlite`, and the ASP.NET Core shared framework; do not add EF Core, Dapper, or Mediator. Keep package versions aligned and pinned consistently with the solution's existing dependency policy.

## Task order

| ID | Task | Depends on | Status |
| --- | --- | --- | --- |
| AUTH-00 | Establish solution structure and shared conventions | — | Complete |
| AUTH-01 | Add the user domain model and tests | AUTH-00 | Complete |
| AUTH-02 | Add SQLite schema, initialization, and user persistence | AUTH-00, AUTH-01 | Complete |
| AUTH-03 | Add password hashing and verification | AUTH-00, AUTH-01 | Complete |
| AUTH-04 | Implement registration vertical slice | AUTH-01, AUTH-02, AUTH-03 | Complete |
| AUTH-05 | Implement login and JWT issuance vertical slice | AUTH-02, AUTH-03 | Complete |
| AUTH-06 | Configure JWT validation in AuthApi | AUTH-05 | Complete |
| AUTH-07 | Map AuthApi HTTP endpoints and contracts | AUTH-04, AUTH-05, AUTH-06 | Complete |
| AUTH-08 | Complete end-to-end auth verification and runbook | AUTH-07 | Complete |

## AUTH-00 — Establish solution structure and shared conventions

**Goal:** Provide AuthApi's layered foundation with the agreed engineering practices.

**Implement**

- Inspect the repository for existing solution/project files and conventions. Reuse and extend the auth projects.
- Create or extend `services/Ballastlane.slnx` with the projects `Ballastlane.Auth.Domain`, `Ballastlane.Auth.Application`, `Ballastlane.Auth.Infrastructure`, `Ballastlane.Auth.Api`, and `Ballastlane.Auth.Tests` under the Auth solution folders. The only HTTP host in this backlog is the auth API.
- Enforce inward references: Domain has no project references; Application references Domain; Infrastructure references Application and Domain; each host references Application and Infrastructure only for composition. Tests reference only the projects they test plus their test host needs.
- Use vertical slices under `Application` for feature behavior. No mediator, generic service layer, or cross-layer endpoint business logic.
- Place each application use case in `src/Ballastlane.Auth.Application/UseCases/<UseCaseName>/` with its request, result, and use-case type in separate files. Put domain entities in `Ballastlane.Auth.Domain`; keep each class, record, and interface in its own source file.
- Name the handler `<UseCaseName>UseCase`. Add a `DependencyInjection.cs` in that use-case folder exposing `Add<UseCaseName>UseCase` with scoped lifetime. Have the host call the extension; keep the registration beside the use case. Use `DependencyInjection` as the class and file name for all DI registration extensions throughout the solution.
- Establish shared configuration, nullable/compiler settings, formatting/analyzer conventions, test commands, and dependency version management consistently with WebApi. Choose xUnit only if the solution has no test framework.
- Add a minimal buildable host and test-project baseline only where needed to prove the structure; do not implement auth behavior in this task.

**Acceptance and proof**

- The solution builds with the documented SDK command.
- All test projects are discovered and run by one documented solution command.
- Project references enforce the dependency direction above; neither Domain nor Application references an API host or Infrastructure.
- AuthApi builds and tests without a product API project or dependency.

## AUTH-01 — Add the user domain model and tests

**Goal:** Represent account identity without persistence, HTTP, or token concerns.

**Implement**

- Add the minimal user entity for authentication: UUID identity, canonical email, password-hash value, and creation timestamp.
- Keep canonicalization and transport validation in the registration application slice. Domain construction must prevent an invalid empty identity or missing required values from becoming a valid user; do not duplicate email parsing policy in multiple layers.
- Do not expose password hashes through public response DTOs. Avoid adding roles, profile data, verification state, or speculative account lifecycle features.

**Acceptance and proof**

- Domain unit tests cover valid construction and rejection of invalid required state.
- Domain has no dependency on SQLite, ASP.NET Core, JWT, or an API project.
- The model supplies the authenticated account's ID/email without depending on a product API.

## AUTH-02 — Add SQLite schema, initialization, and user persistence

**Goal:** Persist users safely in the auth database using direct SQL.

**Implement**

- Add idempotent SQLite initialization for `Users` with UUID primary key, canonical email, password hash, UTC creation time, and a database-enforced unique email constraint. Auth startup creates only auth tables.
- Use `Microsoft.Data.Sqlite` and parameterized SQL only. Add the smallest repository port in Application and Infrastructure implementation required by registration/login; repository operations must support lookup by canonical email and insert with duplicate outcome.
- Treat the database unique constraint as authoritative under concurrent registrations. Translate only the known email uniqueness violation into a duplicate result; preserve unrelated database errors.
- Do not log SQL parameter values or password hashes. Configure the auth database through `ConnectionStrings:AppDb`.

**Acceptance and proof**

- Repository tests use a temporary SQLite database and cover schema creation twice, insert/read round-trip, unique email conflict, and concurrent duplicate inserts yielding one row.
- Tests assert parameterized storage behavior through round-trip values and ensure no plaintext password column exists.
- Initialization does not drop or rewrite existing data, including unrelated tables from previous scaffolding.

## AUTH-03 — Add password hashing and verification

**Goal:** Use the platform password hasher without storing plaintext or implementing cryptography.

**Implement**

- Define the narrow Application port needed to hash and verify a password. Implement it with ASP.NET Core `PasswordHasher<TUser>` in Infrastructure, using the encoded hash format and framework verification result.
- Store only the encoded hash from the hasher. Treat failed verification (including malformed stored hashes) as invalid credentials without exposing details.
- Do not trim or normalize passwords. Do not log password inputs or outputs.

**Acceptance and proof**

- Tests prove a password can be verified against its hash, a wrong password fails, and hashes differ from plaintext.
- Malformed/unsupported stored hash verification fails safely and does not throw through the login use case.
- Application tests can substitute the narrow port; Application does not depend on the ASP.NET password hasher implementation.

## AUTH-04 — Implement registration vertical slice

**Goal:** Complete registration rules and persistence as one application feature.

**Implement**

- Add an isolated `RegisterUser` feature with request, validation, execution, and result types in Application.
- Canonicalize email by trimming and lowercasing invariantly; validate required input, email format, 254-character maximum, and password length of 12–128 characters. Preserve password bytes/characters as supplied; do not trim.
- Hash the password and persist the user through AUTH-02/03 ports. Return a safe result containing only user ID and canonical email.
- Map duplicate canonical email to a distinct application conflict outcome. Do not let races bypass the database uniqueness rule.
- Do not put rules in endpoint code or return a partially created account on validation/persistence failure.

**Acceptance and proof**

- Slice tests cover normalization, each boundary (email length, password 11/12/128/129), malformed/missing values, successful creation, duplicate outcome, and no write for invalid input.
- Tests verify the persisted hash can be validated and that neither the request password nor hash is in the returned result.
- Slice tests use substitute ports; persistence concurrency is covered by AUTH-02 repository tests.

## AUTH-05 — Implement login and JWT issuance vertical slice

**Goal:** Authenticate credentials and issue the documented access token.

**Implement**

- Add isolated `Login` and `GetCurrentUser` application features as appropriate; the login slice looks up the canonical email, verifies the password, and asks a narrow token-issuer port to issue the token.
- Return the same unauthorized outcome for unknown email and wrong password. Do not issue a token in either case. Malformed input remains a validation outcome.
- Issue a 15-minute HS256 JWT with `iss`, `aud`, `iat`, `nbf`, and `exp`; `sub` is the UUID string and `email` is canonical email. No roles or unrelated claims.
- Read issuer, audience, and base64 signing key from shared configuration (`Auth:Jwt:Issuer`, `Auth:Jwt:Audience`, `Auth:Jwt:SigningKeyBase64`). Decode the key and require at least 32 bytes. Invalid or absent signing configuration fails host startup; never use a development fallback key.
- Keep JWT construction in the Infrastructure implementation of the application port; use standard .NET JWT libraries. Application owns the 15-minute lifetime and claim requirements through explicit input/contract, not a dependency on JWT framework types.

**Acceptance and proof**

- Login tests cover correct password, wrong password, unknown email, malformed hash, and indistinguishable unauthorized outcomes.
- Token tests decode the generated token and assert signing algorithm, issuer, audience, lifetime, subject, and email claim.
- Configuration tests cover absent, invalid-base64, undersized, and valid keys; valid configuration creates a token and invalid configuration prevents startup/composition.
- No secret or token appears in logs or source-controlled settings.

## AUTH-06 — Configure JWT validation in AuthApi

**Goal:** Ensure the protected AuthApi endpoint validates the tokens AuthApi issues.

**Implement**

- Configure bearer authentication in AuthApi from its issuer, audience, and decoded signing-key settings. Require HS256 signature, issuer, audience, and expiration validation; set clock skew to 30 seconds.
- Configure claim mapping so the current-account use case receives the validated `sub`. Never derive identity from request body, query, route, or email.
- Require authentication on `GET /api/auth/me`; leave registration and login anonymous.
- Return standard `401` for missing/invalid credentials and `403` only for authenticated callers lacking required authorization. No roles are required for this exercise.

**Acceptance and proof**

- Authorization tests prove a valid issued token can call `/api/auth/me`.
- AuthApi rejects missing, malformed, expired, wrong-key, wrong-issuer, and wrong-audience tokens with `401`.
- Current-account tests prove `sub` is used and a client-supplied user ID cannot override it.

## AUTH-07 — Map AuthApi HTTP endpoints and contracts

**Goal:** Expose the application use cases through the documented HTTP contract.

**Implement**

- Add thin Minimal API route groups for `POST /api/auth/register`, `POST /api/auth/login`, and authenticated `GET /api/auth/me`.
- Put each endpoint in `src/Ballastlane.Auth.Api/UseCases/<UseCaseName>/<UseCaseName>Endpoint.cs`, exposing `Map<UseCaseName>Endpoint` on the auth route group. Keep its route, authorization metadata, and result mapping in that slice. `Program.cs` composes the host and calls these extensions; it contains no endpoint handler bodies.
- Bind documented JSON fields and map application outcomes: registration success `201` with `{id,email}`; duplicate `409`; validation `400` using `application/problem+json`; login success `200` with `{accessToken,tokenType,expiresIn}`; invalid credentials `401` with a generic indistinguishable response; `/me` success `200` with `{id,email}`.
- Ensure register/login are anonymous and `/me` requires bearer auth. Do not return hashes, passwords, signing configuration, stack traces, or internal database details.
- Use the same Problem Details, JSON naming, logging/redaction, and endpoint conventions as WebApi.

**Acceptance and proof**

- AuthApi HTTP tests exercise all success/failure status codes, content types, response fields, and auth requirements.
- Tests verify registration and login responses never contain submitted password or stored hash; login failures do not disclose account existence.
- `/me` returns the identity from `sub` and cannot be called anonymously.
- Endpoint handlers contain only transport binding, use-case invocation, and result-to-HTTP mapping.

## AUTH-08 — Complete end-to-end auth verification and runbook

**Goal:** Prove the complete registration, login, and current-account flow in AuthApi and make it reproducible.

**Implement**

- Add an end-to-end test using temporary SQLite and test signing configuration: register, log in, call `/api/auth/me`, and verify the returned identity matches the registered account.
- Cover duplicate registration, invalid registration, wrong/unknown login, expired/invalid tokens, and two registered users each retrieving their own account. Prove a query-supplied user ID cannot override the token identity.
- Add only non-secret setup instructions for local SQLite and JWT environment variables. Never commit a real key or include one in sample configuration; provide a command to generate a random 32-byte base64 key.
- Update README links and the auth spec/backlog references if endpoint contracts or solution commands changed during implementation.

**Acceptance and proof**

- Focused and full test suites pass, and the full solution builds from a clean checkout using documented commands.
- The documented local run path starts AuthApi against its SQLite database and demonstrates the authenticated current-account flow.
- The final diff contains no real credentials, secrets, plaintext password persistence, unrelated product changes, EF, Dapper, or Mediator.
