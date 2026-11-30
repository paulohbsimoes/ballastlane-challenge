# Easy Local Run & Evaluator Onboarding Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Enable company evaluators to run, explore, and verify the full-stack Ballastlane Movie Watchlist challenge with a single cross-platform command (`npm start`), idempotent auto-seeded demo data, an optional Docker Compose setup, and an evaluator-first `README.md`.

**Architecture:** A minimal, zero-dependency root `package.json` orchestrates pure Node.js ESM scripts under `scripts/` (`lib/env.mjs`, `seed-demo.mjs`, `start.mjs`, `verify.mjs`) using only built-in Node APIs (`node:http`, `node:net`, `node:crypto`, `node:child_process`, `node:fs`, `fetch`). The scripts preserve all backend C# services unchanged and communicate strictly over the real HTTP APIs; the same `scripts/seed-demo.mjs` is reused by an optional `docker-compose.yml` stack featuring multi-stage `.NET 10` and `nginx:alpine` images.

**Tech Stack:** Node.js 20+ (ESM, `node:test`), .NET 10 SDK, React 19 / Vite 7, Docker / Docker Compose (optional), Nginx Alpine.

## Global Constraints

- Minimum primary runtime requirements: `.NET 10 SDK` and `Node.js 20+` (Docker is optional).
- Zero third-party npm dependencies in the root `package.json`.
- Zero changes to backend C# source code in `services/Auth/src` or `services/MovieWatchlist/src`.
- Default ports: `AUTH_PORT=5101`, `WATCHLIST_PORT=5269`, `FRONTEND_PORT=5173`.
- Default demo credentials: `DEMO_EMAIL=demo@ballastlane.local`, `DEMO_PASSWORD=DemoPassphrase123!`.
- Never log JWT access tokens or `OMDB_API_KEY` values to stdout/stderr.
- Keep `Auth` (`ballastlane.db`) and `MovieWatchlist` (`movie-watchlist.db`) SQLite databases strictly separate.
- `OMDB_API_KEY` must remain optional; demo seeding and watchlist CRUD must succeed when unset.

---

### Task 1: Root Manifest, `.env.example`, and Environment Config Loader (`scripts/lib/env.mjs`)

**Files:**
- Create: `package.json`
- Create: `.env.example`
- Create: `scripts/lib/env.mjs`
- Test: `scripts/env.test.mjs`

**Interfaces:**
- Consumes: Node built-ins (`node:crypto`, `node:fs`, `node:path`).
- Produces (`scripts/lib/env.mjs`):
  - `parseEnvContent(content: string): Record<string, string>`
  - `loadDotEnv(filePath: string, targetEnv?: Record<string, string | undefined>): Record<string, string | undefined>`
  - `resolveRuntimeConfig(repoRoot: string, env?: Record<string, string | undefined>): RuntimeConfig`
    where `RuntimeConfig` has:
    `{ authPort: number, watchlistPort: number, frontendPort: number, authUrl: string, watchlistUrl: string, frontendUrl: string, authDbPath: string, watchlistDbPath: string, jwtIssuer: string, jwtAudience: string, jwtSigningKeyBase64: string, jwtKeyGenerated: boolean, omdbApiKey: string, demoEmail: string, demoPassword: string, autoSeed: boolean }`

- [ ] **Step 1: Create root `package.json` and `.env.example`**

Write `package.json`:
```json
{
  "name": "ballastlane-challenge",
  "private": true,
  "type": "module",
  "engines": {
    "node": ">=20.0.0"
  },
  "scripts": {
    "start": "node scripts/start.mjs",
    "seed": "node scripts/seed-demo.mjs",
    "test:scripts": "node --test scripts/*.test.mjs",
    "verify": "node scripts/verify.mjs"
  }
}
```

Write `.env.example`:
```dotenv
# Optional: OMDb API key for live movie catalog search, cover lookup, and poster enrichment.
# Leave empty to run completely offline with auto-seeded demo movies and manual add/edit.
# Get a free key at https://www.omdbapi.com/apikey.aspx
OMDB_API_KEY=

# Optional: 32+ byte base64 HMAC signing key shared by AuthApi and MovieWatchlistApi.
# Leave empty during `npm start` to auto-generate a fresh random key per run.
# Set a fixed value if you want browser login sessions to survive restarts.
JWT_SIGNING_KEY_BASE64=

# Optional local ports (defaults shown)
AUTH_PORT=5101
WATCHLIST_PORT=5269
FRONTEND_PORT=5173

# Optional auto-seeded demo account credentials (defaults shown)
DEMO_EMAIL=demo@ballastlane.local
DEMO_PASSWORD=DemoPassphrase123!

# Set to false to skip automatic demo seeding on `npm start`
AUTO_SEED=true
```

- [ ] **Step 2: Write the failing unit tests in `scripts/env.test.mjs`**

```javascript
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { loadDotEnv, parseEnvContent, resolveRuntimeConfig } from './lib/env.mjs';

test('parseEnvContent parses keys, comments, quotes, export prefix, and equals signs in values', () => {
  const parsed = parseEnvContent([
    '# comment line',
    '',
    'OMDB_API_KEY=abc123',
    'export DEMO_EMAIL="demo@example.com"',
    "DEMO_PASSWORD='P@ss=word!'",
    'JWT_SIGNING_KEY_BASE64=YWJjZGVm==',
    'EMPTY_VALUE=',
  ].join('\n'));

  assert.deepEqual(parsed, {
    OMDB_API_KEY: 'abc123',
    DEMO_EMAIL: 'demo@example.com',
    DEMO_PASSWORD: 'P@ss=word!',
    JWT_SIGNING_KEY_BASE64: 'YWJjZGVm==',
    EMPTY_VALUE: '',
  });
});

test('loadDotEnv populates missing keys without overriding existing environment variables', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ballastlane-env-'));
  const envPath = path.join(dir, '.env');
  fs.writeFileSync(envPath, 'OMDB_API_KEY=from-file\nAUTH_PORT=6101\n', 'utf8');

  try {
    const target = { OMDB_API_KEY: 'from-process' };
    loadDotEnv(envPath, target);

    assert.equal(target.OMDB_API_KEY, 'from-process');
    assert.equal(target.AUTH_PORT, '6101');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('loadDotEnv ignores missing .env files without throwing', () => {
  const target = {};
  loadDotEnv(path.join(os.tmpdir(), 'nonexistent-ballastlane.env'), target);
  assert.deepEqual(target, {});
});

test('resolveRuntimeConfig applies defaults and generates a valid 32-byte base64 JWT signing key', () => {
  const repoRoot = path.resolve('C:/example/repo');
  const config = resolveRuntimeConfig(repoRoot, {});

  assert.equal(config.authPort, 5101);
  assert.equal(config.watchlistPort, 5269);
  assert.equal(config.frontendPort, 5173);
  assert.equal(config.authUrl, 'http://localhost:5101');
  assert.equal(config.watchlistUrl, 'http://localhost:5269');
  assert.equal(config.frontendUrl, 'http://localhost:5173');
  assert.equal(config.authDbPath, path.join(repoRoot, 'ballastlane.db'));
  assert.equal(config.watchlistDbPath, path.join(repoRoot, 'movie-watchlist.db'));
  assert.equal(config.jwtIssuer, 'ballastlane');
  assert.equal(config.jwtAudience, 'ballastlane-clients');
  assert.equal(config.jwtKeyGenerated, true);
  assert.equal(Buffer.from(config.jwtSigningKeyBase64, 'base64').length, 32);
  assert.equal(config.omdbApiKey, '');
  assert.equal(config.demoEmail, 'demo@ballastlane.local');
  assert.equal(config.demoPassword, 'DemoPassphrase123!');
  assert.equal(config.autoSeed, true);
});

test('resolveRuntimeConfig respects explicit overrides and AUTO_SEED=false', () => {
  const explicitKey = Buffer.alloc(32, 7).toString('base64');
  const config = resolveRuntimeConfig(path.resolve('C:/example/repo'), {
    AUTH_PORT: '6101',
    WATCHLIST_PORT: '6269',
    FRONTEND_PORT: '6173',
    JWT_SIGNING_KEY_BASE64: explicitKey,
    OMDB_API_KEY: 'my-key',
    DEMO_EMAIL: 'custom@example.com',
    DEMO_PASSWORD: 'CustomPassword123!',
    AUTO_SEED: 'false',
  });

  assert.equal(config.authPort, 6101);
  assert.equal(config.watchlistPort, 6269);
  assert.equal(config.frontendPort, 6173);
  assert.equal(config.jwtSigningKeyBase64, explicitKey);
  assert.equal(config.jwtKeyGenerated, false);
  assert.equal(config.omdbApiKey, 'my-key');
  assert.equal(config.demoEmail, 'custom@example.com');
  assert.equal(config.demoPassword, 'CustomPassword123!');
  assert.equal(config.autoSeed, false);
});

test('resolveRuntimeConfig rejects invalid ports and short JWT signing keys', () => {
  assert.throws(
    () => resolveRuntimeConfig(process.cwd(), { AUTH_PORT: 'not-a-port' }),
    /AUTH_PORT must be a valid port/,
  );

  assert.throws(
    () => resolveRuntimeConfig(process.cwd(), { JWT_SIGNING_KEY_BASE64: Buffer.from('short').toString('base64') }),
    /JWT_SIGNING_KEY_BASE64 must decode to at least 32 bytes/,
  );
});
```

- [ ] **Step 3: Run test to verify it fails**

Run: `node --test scripts/env.test.mjs`
Expected: FAIL with `ERR_MODULE_NOT_FOUND` for `./lib/env.mjs`.

- [ ] **Step 4: Implement `scripts/lib/env.mjs`**

```javascript
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export function parseEnvContent(content) {
  const result = {};
  for (const rawLine of content.split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('#')) {
      continue;
    }

    const withoutExport = trimmed.startsWith('export ') ? trimmed.slice(7).trim() : trimmed;
    const separatorIndex = withoutExport.indexOf('=');
    if (separatorIndex <= 0) {
      continue;
    }

    const key = withoutExport.slice(0, separatorIndex).trim();
    let value = withoutExport.slice(separatorIndex + 1).trim();

    if (
      (value.startsWith('"') && value.endsWith('"') && value.length >= 2) ||
      (value.startsWith("'") && value.endsWith("'") && value.length >= 2)
    ) {
      value = value.slice(1, -1);
    }

    result[key] = value;
  }

  return result;
}

export function loadDotEnv(filePath, targetEnv = process.env) {
  if (!fs.existsSync(filePath)) {
    return targetEnv;
  }

  const parsed = parseEnvContent(fs.readFileSync(filePath, 'utf8'));
  for (const [key, value] of Object.entries(parsed)) {
    if (targetEnv[key] === undefined) {
      targetEnv[key] = value;
    }
  }

  return targetEnv;
}

function parsePort(name, rawValue, fallback) {
  if (rawValue === undefined || rawValue.trim() === '') {
    return fallback;
  }

  const parsed = Number(rawValue.trim());
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 65535) {
    throw new Error(`${name} must be a valid port between 1 and 65535 (received "${rawValue}").`);
  }

  return parsed;
}

function parseJwtSigningKey(rawValue) {
  const trimmed = rawValue?.trim() ?? '';
  if (!trimmed) {
    return {
      key: crypto.randomBytes(32).toString('base64'),
      generated: true,
    };
  }

  const decoded = Buffer.from(trimmed, 'base64');
  if (decoded.length < 32 || decoded.toString('base64').replace(/=+$/, '') !== trimmed.replace(/=+$/, '')) {
    throw new Error('JWT_SIGNING_KEY_BASE64 must decode to at least 32 bytes of valid base64.');
  }

  return {
    key: trimmed,
    generated: false,
  };
}

export function resolveRuntimeConfig(repoRoot, env = process.env) {
  const authPort = parsePort('AUTH_PORT', env.AUTH_PORT, 5101);
  const watchlistPort = parsePort('WATCHLIST_PORT', env.WATCHLIST_PORT, 5269);
  const frontendPort = parsePort('FRONTEND_PORT', env.FRONTEND_PORT, 5173);
  const { key: jwtSigningKeyBase64, generated: jwtKeyGenerated } = parseJwtSigningKey(env.JWT_SIGNING_KEY_BASE64);

  const autoSeedRaw = (env.AUTO_SEED ?? 'true').trim().toLowerCase();
  const autoSeed = !['false', '0', 'no', 'off'].includes(autoSeedRaw);

  return {
    authPort,
    watchlistPort,
    frontendPort,
    authUrl: `http://localhost:${authPort}`,
    watchlistUrl: `http://localhost:${watchlistPort}`,
    frontendUrl: `http://localhost:${frontendPort}`,
    authDbPath: path.join(repoRoot, 'ballastlane.db'),
    watchlistDbPath: path.join(repoRoot, 'movie-watchlist.db'),
    jwtIssuer: (env.JWT_ISSUER ?? 'ballastlane').trim() || 'ballastlane',
    jwtAudience: (env.JWT_AUDIENCE ?? 'ballastlane-clients').trim() || 'ballastlane-clients',
    jwtSigningKeyBase64,
    jwtKeyGenerated,
    omdbApiKey: (env.OMDB_API_KEY ?? '').trim(),
    demoEmail: (env.DEMO_EMAIL ?? 'demo@ballastlane.local').trim() || 'demo@ballastlane.local',
    demoPassword: (env.DEMO_PASSWORD ?? 'DemoPassphrase123!').trim() || 'DemoPassphrase123!',
    autoSeed,
  };
}
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `node --test scripts/env.test.mjs`
Expected: PASS (all 6 tests green).

- [ ] **Step 6: Commit**

```bash
git add package.json .env.example scripts/lib/env.mjs scripts/env.test.mjs
git commit -m "feat(scripts): add root package manifest, .env.example, and env loader"
```

---

### Task 2: Cross-Platform Idempotent Demo Seeder (`scripts/seed-demo.mjs`)

**Files:**
- Create: `scripts/seed-demo.mjs`
- Modify: `scripts/seed-demo.ps1:51-57`
- Test: `scripts/seed-demo.test.mjs`

**Interfaces:**
- Consumes: `loadDotEnv`, `resolveRuntimeConfig` from `./lib/env.mjs`.
- Produces (`scripts/seed-demo.mjs`):
  - `DEMO_MOVIES`: readonly array of 5 seed movie objects `{ title, imdbId, year, director, status }`.
  - `waitForHttpReady(url: string, options?: { timeoutMs?: number, intervalMs?: number, label?: string }): Promise<void>`
  - `seedDemo(options: { authUrl: string, watchlistUrl: string, demoEmail: string, demoPassword: string, wait?: boolean, timeoutMs?: number, intervalMs?: number, log?: (msg: string) => void }): Promise<{ accountCreated: boolean, createdCount: number, updatedCount: number, totalCount: number }>`

- [ ] **Step 1: Write the failing tests in `scripts/seed-demo.test.mjs`**

```javascript
import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import { DEMO_MOVIES, seedDemo, waitForHttpReady } from './seed-demo.mjs';

function createStubApis() {
  const users = new Map();
  const entries = [];
  let nextId = 1;
  const authRequests = [];
  const watchlistRequests = [];

  const authServer = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : null;
    authRequests.push({ method: req.method, url: req.url });

    if (req.method === 'GET' && req.url === '/api/auth/me') {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ title: 'Unauthorized' }));
      return;
    }

    if (req.method === 'POST' && req.url === '/api/auth/register') {
      if (users.has(body.email)) {
        res.writeHead(409, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ title: 'Conflict' }));
        return;
      }
      users.set(body.email, body.password);
      res.writeHead(201, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ id: 'user-1', email: body.email }));
      return;
    }

    if (req.method === 'POST' && req.url === '/api/auth/login') {
      if (users.get(body.email) !== body.password) {
        res.writeHead(401, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ title: 'Invalid credentials' }));
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ accessToken: 'stub-jwt-secret-token', expiresAt: '2099-01-01T00:00:00Z' }));
      return;
    }

    res.writeHead(404).end();
  });

  const watchlistServer = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : null;
    watchlistRequests.push({ method: req.method, url: req.url, body });

    if (req.headers.authorization !== 'Bearer stub-jwt-secret-token') {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ title: 'Unauthorized' }));
      return;
    }

    if (req.method === 'GET' && req.url === '/api/watchlist') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(entries));
      return;
    }

    if (req.method === 'POST' && req.url === '/api/watchlist') {
      const created = {
        id: `entry-${nextId++}`,
        title: body.title,
        imdbId: body.imdbId ?? null,
        year: body.year ?? null,
        director: body.director ?? null,
        posterUrl: body.imdbId ? `https://posters.example/${body.imdbId}.jpg` : null,
        status: 'planned',
      };
      entries.push(created);
      res.writeHead(201, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(created));
      return;
    }

    if (req.method === 'PUT' && req.url?.startsWith('/api/watchlist/')) {
      const id = req.url.split('/').pop();
      const target = entries.find((item) => item.id === id);
      if (!target) {
        res.writeHead(404).end();
        return;
      }
      target.title = body.title;
      target.status = body.status;
      target.year = body.year ?? null;
      target.director = body.director ?? null;
      target.posterUrl = body.posterUrl ?? null;
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(target));
      return;
    }

    res.writeHead(404).end();
  });

  return { authServer, watchlistServer, entries, authRequests, watchlistRequests };
}

async function listen(server) {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  return `http://127.0.0.1:${port}`;
}

test('seedDemo creates demo account, seeds 5 movies, preserves posterUrl on status sync, and is idempotent', async () => {
  const { authServer, watchlistServer, entries } = createStubApis();
  const authUrl = await listen(authServer);
  const watchlistUrl = await listen(watchlistServer);
  const logs = [];

  try {
    const first = await seedDemo({
      authUrl,
      watchlistUrl,
      demoEmail: 'demo@ballastlane.local',
      demoPassword: 'DemoPassphrase123!',
      log: (line) => logs.push(line),
    });

    assert.equal(first.accountCreated, true);
    assert.equal(first.createdCount, DEMO_MOVIES.length);
    assert.equal(first.updatedCount, DEMO_MOVIES.filter((m) => m.status === 'watched').length);
    assert.equal(first.totalCount, DEMO_MOVIES.length);

    const matrix = entries.find((e) => e.imdbId === 'tt0133093');
    assert.equal(matrix.status, 'watched');
    assert.equal(matrix.director, 'Lana Wachowski, Lilly Wachowski');
    assert.equal(matrix.posterUrl, 'https://posters.example/tt0133093.jpg');

    // Never log the JWT token
    assert.equal(logs.some((line) => line.includes('stub-jwt-secret-token')), false);

    // Second run must be completely idempotent
    const second = await seedDemo({
      authUrl,
      watchlistUrl,
      demoEmail: 'demo@ballastlane.local',
      demoPassword: 'DemoPassphrase123!',
      log: () => {},
    });

    assert.equal(second.accountCreated, false);
    assert.equal(second.createdCount, 0);
    assert.equal(second.updatedCount, 0);
    assert.equal(entries.length, DEMO_MOVIES.length);
  } finally {
    authServer.close();
    watchlistServer.close();
  }
});

test('waitForHttpReady retries until endpoint responds with HTTP status below 500', async () => {
  let attempts = 0;
  const server = http.createServer((_req, res) => {
    attempts += 1;
    if (attempts < 3) {
      res.writeHead(503).end();
      return;
    }
    res.writeHead(401).end();
  });

  const baseUrl = await listen(server);
  try {
    await waitForHttpReady(`${baseUrl}/api/auth/me`, { timeoutMs: 3000, intervalMs: 25, label: 'AuthApi' });
    assert.equal(attempts, 3);
  } finally {
    server.close();
  }
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test scripts/seed-demo.test.mjs`
Expected: FAIL with `ERR_MODULE_NOT_FOUND` for `./seed-demo.mjs`.

- [ ] **Step 3: Implement `scripts/seed-demo.mjs`**

```javascript
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadDotEnv, resolveRuntimeConfig } from './lib/env.mjs';

export const DEMO_MOVIES = Object.freeze([
  { title: 'The Matrix', imdbId: 'tt0133093', year: 1999, director: 'Lana Wachowski, Lilly Wachowski', status: 'watched' },
  { title: 'Inception', imdbId: 'tt1375666', year: 2010, director: 'Christopher Nolan', status: 'watched' },
  { title: 'Interstellar', imdbId: 'tt0816692', year: 2014, director: 'Christopher Nolan', status: 'planned' },
  { title: 'Arrival', imdbId: null, year: 2016, director: 'Denis Villeneuve', status: 'planned' },
  { title: 'Spirited Away', imdbId: null, year: 2001, director: 'Hayao Miyazaki', status: 'watched' },
]);

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function waitForHttpReady(url, { timeoutMs = 60_000, intervalMs = 500, label = url } = {}) {
  const deadline = Date.now() + timeoutMs;
  let lastError = 'no response';

  while (Date.now() < deadline) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(3_000) });
      if (response.status < 500) {
        return;
      }
      lastError = `HTTP ${response.status}`;
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
    }

    await delay(intervalMs);
  }

  throw new Error(`Timed out waiting for ${label} at ${url} (${lastError}).`);
}

async function readErrorSummary(response) {
  try {
    const text = await response.text();
    return text ? `${response.status} ${response.statusText}: ${text}` : `${response.status} ${response.statusText}`;
  } catch {
    return `${response.status} ${response.statusText}`;
  }
}

export async function seedDemo({
  authUrl,
  watchlistUrl,
  demoEmail,
  demoPassword,
  wait = false,
  timeoutMs = 60_000,
  intervalMs = 500,
  log = console.log,
}) {
  const authBase = authUrl.replace(/\/+$/, '');
  const watchlistBase = watchlistUrl.replace(/\/+$/, '');

  if (wait) {
    await Promise.all([
      waitForHttpReady(`${authBase}/api/auth/me`, { timeoutMs, intervalMs, label: 'AuthApi' }),
      waitForHttpReady(`${watchlistBase}/api/watchlist`, { timeoutMs, intervalMs, label: 'MovieWatchlistApi' }),
    ]);
  }

  const credentials = JSON.stringify({ email: demoEmail, password: demoPassword });

  // 1. Register demo account (idempotent: 201 Created or 409 Conflict)
  const registerResponse = await fetch(`${authBase}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: credentials,
  });

  let accountCreated = false;
  if (registerResponse.status === 201) {
    accountCreated = true;
    log(`[seed] Created demo account: ${demoEmail}`);
  } else if (registerResponse.status === 409) {
    log(`[seed] Demo account already exists: ${demoEmail}`);
  } else {
    throw new Error(`Failed to register demo account (${await readErrorSummary(registerResponse)}).`);
  }

  // 2. Sign in to obtain a bearer JWT (never logged)
  const loginResponse = await fetch(`${authBase}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: credentials,
  });

  if (!loginResponse.ok) {
    throw new Error(`Failed to sign in with demo account (${await readErrorSummary(loginResponse)}).`);
  }

  const { accessToken } = await loginResponse.json();
  const authHeaders = {
    Authorization: `Bearer ${accessToken}`,
    'Content-Type': 'application/json',
  };

  // 3. Read current watchlist entries
  const listResponse = await fetch(`${watchlistBase}/api/watchlist`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!listResponse.ok) {
    throw new Error(`Failed to list demo watchlist (${await readErrorSummary(listResponse)}).`);
  }

  const existingEntries = await listResponse.json();
  let createdCount = 0;
  let updatedCount = 0;

  for (const movie of DEMO_MOVIES) {
    let match = movie.imdbId
      ? existingEntries.find((entry) => entry.imdbId === movie.imdbId)
      : existingEntries.find((entry) => entry.imdbId == null && entry.title === movie.title);

    if (!match) {
      const payload = { title: movie.title };
      if (movie.imdbId !== null) payload.imdbId = movie.imdbId;
      if (movie.year !== null) payload.year = movie.year;
      if (movie.director !== null) payload.director = movie.director;

      const addResponse = await fetch(`${watchlistBase}/api/watchlist`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify(payload),
      });

      if (!addResponse.ok) {
        throw new Error(`Failed to add demo movie "${movie.title}" (${await readErrorSummary(addResponse)}).`);
      }

      match = await addResponse.json();
      existingEntries.push(match);
      createdCount += 1;
    }

    if (match.status !== movie.status) {
      const updatePayload = {
        title: match.title,
        status: movie.status,
        year: match.year ?? null,
        director: match.director ?? null,
        posterUrl: match.posterUrl ?? null,
      };

      const updateResponse = await fetch(`${watchlistBase}/api/watchlist/${match.id}`, {
        method: 'PUT',
        headers: authHeaders,
        body: JSON.stringify(updatePayload),
      });

      if (!updateResponse.ok) {
        throw new Error(`Failed to sync demo movie "${movie.title}" (${await readErrorSummary(updateResponse)}).`);
      }

      updatedCount += 1;
    }
  }

  log(`[seed] Demo data ready (${createdCount} added, ${updatedCount} statuses synced, ${existingEntries.length} total).`);

  return {
    accountCreated,
    createdCount,
    updatedCount,
    totalCount: existingEntries.length,
  };
}

function parseCliArgs(argv) {
  const args = { wait: false, authUrl: null, watchlistUrl: null };
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === '--wait') {
      args.wait = true;
    } else if (token === '--auth-url' && argv[i + 1]) {
      args.authUrl = argv[++i];
    } else if (token === '--watchlist-url' && argv[i + 1]) {
      args.watchlistUrl = argv[++i];
    }
  }
  return args;
}

const isDirectExecution = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectExecution) {
  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  loadDotEnv(path.join(repoRoot, '.env'), process.env);
  const config = resolveRuntimeConfig(repoRoot, process.env);
  const cli = parseCliArgs(process.argv.slice(2));

  try {
    await seedDemo({
      authUrl: cli.authUrl || process.env.AUTH_URL || config.authUrl,
      watchlistUrl: cli.watchlistUrl || process.env.WATCHLIST_URL || config.watchlistUrl,
      demoEmail: config.demoEmail,
      demoPassword: config.demoPassword,
      wait: cli.wait,
    });
  } catch (error) {
    console.error(`[seed] ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  }
}
```

- [ ] **Step 4: Align `scripts/seed-demo.ps1` movie directors with `DEMO_MOVIES`**

Update lines 51–57 of `scripts/seed-demo.ps1` so both scripts produce identical demo records:
```powershell
$seedMovies = @(
    @{ title = "The Matrix"; imdbId = "tt0133093"; year = 1999; director = "Lana Wachowski, Lilly Wachowski"; status = "watched" },
    @{ title = "Inception"; imdbId = "tt1375666"; year = 2010; director = "Christopher Nolan"; status = "watched" },
    @{ title = "Interstellar"; imdbId = "tt0816692"; year = 2014; director = "Christopher Nolan"; status = "planned" },
    @{ title = "Arrival"; imdbId = $null; year = 2016; director = "Denis Villeneuve"; status = "planned" },
    @{ title = "Spirited Away"; imdbId = $null; year = 2001; director = "Hayao Miyazaki"; status = "watched" }
)
```

- [ ] **Step 5: Run all script tests to verify they pass**

Run: `npm run test:scripts`
Expected: PASS (all tests in `scripts/env.test.mjs` and `scripts/seed-demo.test.mjs` pass).

- [ ] **Step 6: Commit**

```bash
git add scripts/seed-demo.mjs scripts/seed-demo.test.mjs scripts/seed-demo.ps1
git commit -m "feat(scripts): add cross-platform idempotent demo seeder"
```

---

### Task 3: One-Command Local Runner (`scripts/start.mjs`) and Verification Runner (`scripts/verify.mjs`)

**Files:**
- Create: `scripts/start.mjs`
- Create: `scripts/verify.mjs`

**Interfaces:**
- Consumes:
  - `loadDotEnv`, `resolveRuntimeConfig` from `./lib/env.mjs`
  - `seedDemo`, `waitForHttpReady` from `./seed-demo.mjs`
- Produces:
  - `npm start` entrypoint (`scripts/start.mjs`)
  - `npm run verify` entrypoint (`scripts/verify.mjs`)

- [ ] **Step 1: Implement `scripts/start.mjs`**

```javascript
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';
import { loadDotEnv, resolveRuntimeConfig } from './lib/env.mjs';
import { seedDemo, waitForHttpReady } from './seed-demo.mjs';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const IS_WINDOWS = process.platform === 'win32';

function resolveNpmInvocation(args) {
  if (process.env.npm_execpath && fs.existsSync(process.env.npm_execpath)) {
    return { command: process.execPath, args: [process.env.npm_execpath, ...args] };
  }
  if (IS_WINDOWS) {
    return { command: 'cmd.exe', args: ['/d', '/s', '/c', 'npm', ...args] };
  }
  return { command: 'npm', args };
}

function checkNodeVersion() {
  const major = Number(process.versions.node.split('.')[0]);
  if (major < 20) {
    throw new Error(`Node.js 20+ is required (detected v${process.versions.node}).`);
  }
}

function checkDotnetSdk() {
  const result = spawnSync('dotnet', ['--version'], { encoding: 'utf8' });
  if (result.error || result.status !== 0) {
    throw new Error('The .NET 10 SDK is required. Install it from https://dotnet.microsoft.com/download and retry.');
  }

  const version = result.stdout.trim();
  const major = Number(version.split('.')[0]);
  if (!Number.isInteger(major) || major < 10) {
    throw new Error(`.NET 10 SDK is required (detected ${version}). Install .NET 10 from https://dotnet.microsoft.com/download.`);
  }

  console.log(`[setup] Using .NET SDK ${version} and Node.js v${process.versions.node}`);
}

function checkPortFree(port, serviceName) {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on('error', (error) => {
      if (error.code === 'EADDRINUSE') {
        reject(new Error(`Port ${port} (needed for ${serviceName}) is already in use. Stop the process using port ${port} or override the port in .env.`));
        return;
      }
      reject(error);
    });
    server.listen(port, '127.0.0.1', () => {
      server.close(() => resolve());
    });
  });
}

function runCommandSync(command, args, label, options = {}) {
  console.log(`[setup] ${label}...`);
  const result = spawnSync(command, args, {
    cwd: REPO_ROOT,
    stdio: 'inherit',
    ...options,
  });

  if (result.error) {
    throw new Error(`${label} failed to start: ${result.error.message}`);
  }
  if (result.status !== 0) {
    throw new Error(`${label} failed with exit code ${result.status}.`);
  }
}

function pipePrefixed(stream, prefix, writer) {
  if (!stream) return;
  const rl = readline.createInterface({ input: stream });
  rl.on('line', (line) => {
    if (line.trim().length > 0) {
      writer(`${prefix} ${line}\n`);
    }
  });
}

function terminateChild(child) {
  if (!child || child.exitCode !== null || child.killed) {
    return Promise.resolve();
  }

  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (!settled) {
        settled = true;
        resolve();
      }
    };

    child.once('exit', finish);

    if (IS_WINDOWS) {
      const killer = spawn('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
      killer.once('exit', finish);
      killer.once('error', () => {
        try {
          child.kill('SIGTERM');
        } catch {
          // Process already exited
        }
        finish();
      });
      return;
    }

    try {
      child.kill('SIGTERM');
    } catch {
      finish();
      return;
    }

    setTimeout(() => {
      if (!settled) {
        try {
          child.kill('SIGKILL');
        } catch {
          // Process already exited
        }
        finish();
      }
    }, 3_000).unref();
  });
}

function printReadyBanner(config) {
  const omdbStatus = config.omdbApiKey
    ? 'Configured (live movie search & cover auto-fill enabled)'
    : 'Not configured (demo movies & manual add work; set OMDB_API_KEY in .env for live search)';

  console.log('');
  console.log('========================================================================');
  console.log('  Ballastlane Movie Watchlist is running!');
  console.log('========================================================================');
  console.log(`  App URL        : ${config.frontendUrl}`);
  if (config.autoSeed) {
    console.log(`  Demo Email     : ${config.demoEmail}`);
    console.log(`  Demo Password  : ${config.demoPassword}`);
  } else {
    console.log('  Demo Seeding   : Skipped (AUTO_SEED=false)');
  }
  console.log(`  Auth API       : ${config.authUrl}`);
  console.log(`  Watchlist API  : ${config.watchlistUrl}`);
  console.log(`  Swagger UI     : ${config.watchlistUrl}/swagger`);
  console.log(`  OMDb Search    : ${omdbStatus}`);
  console.log('------------------------------------------------------------------------');
  console.log('  Press Ctrl+C to stop all services.');
  console.log('========================================================================');
  console.log('');
}

async function main() {
  checkNodeVersion();
  checkDotnetSdk();

  loadDotEnv(path.join(REPO_ROOT, '.env'), process.env);
  const config = resolveRuntimeConfig(REPO_ROOT, process.env);

  await checkPortFree(config.authPort, 'AuthApi');
  await checkPortFree(config.watchlistPort, 'MovieWatchlistApi');
  await checkPortFree(config.frontendPort, 'Frontend');

  const frontendNodeModules = path.join(REPO_ROOT, 'frontend', 'node_modules');
  if (!fs.existsSync(frontendNodeModules)) {
    const install = resolveNpmInvocation(['--prefix', 'frontend', 'install']);
    runCommandSync(install.command, install.args, 'Installing frontend dependencies');
  }

  runCommandSync('dotnet', ['build', 'services/Ballastlane.slnx', '--nologo'], 'Building .NET backend services');

  const children = [];
  let shuttingDown = false;

  async function shutdown(exitCode = 0) {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log('\n[setup] Stopping all services...');
    await Promise.all(children.map((entry) => terminateChild(entry.process)));
    process.exit(exitCode);
  }

  process.on('SIGINT', () => void shutdown(0));
  process.on('SIGTERM', () => void shutdown(0));

  function launchService(name, prefix, command, args, env) {
    const child = spawn(command, args, {
      cwd: REPO_ROOT,
      env: { ...process.env, ...env },
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    pipePrefixed(child.stdout, prefix, (chunk) => process.stdout.write(chunk));
    pipePrefixed(child.stderr, prefix, (chunk) => process.stderr.write(chunk));

    child.on('exit', (code, signal) => {
      if (shuttingDown) return;
      console.error(`\n[setup] ${name} exited unexpectedly (code=${code ?? 'null'}, signal=${signal ?? 'none'}).`);
      void shutdown(code && code !== 0 ? code : 1);
    });

    children.push({ name, process: child });
    return child;
  }

  const sharedJwtEnv = {
    ASPNETCORE_ENVIRONMENT: 'Development',
    Auth__Jwt__Issuer: config.jwtIssuer,
    Auth__Jwt__Audience: config.jwtAudience,
    Auth__Jwt__SigningKeyBase64: config.jwtSigningKeyBase64,
  };

  launchService(
    'AuthApi',
    '[auth]     ',
    'dotnet',
    ['run', '--project', 'services/Auth/src/Ballastlane.Auth.Api', '--no-build', '--no-launch-profile'],
    {
      ...sharedJwtEnv,
      ASPNETCORE_URLS: config.authUrl,
      ConnectionStrings__AppDb: `Data Source=${config.authDbPath}`,
    },
  );

  const watchlistEnv = {
    ...sharedJwtEnv,
    ASPNETCORE_URLS: config.watchlistUrl,
    ConnectionStrings__AppDb: `Data Source=${config.watchlistDbPath}`,
  };
  if (config.omdbApiKey) {
    watchlistEnv.Omdb__ApiKey = config.omdbApiKey;
  }

  launchService(
    'MovieWatchlistApi',
    '[watchlist]',
    'dotnet',
    ['run', '--project', 'services/MovieWatchlist/src/Ballastlane.MovieWatchlist.Api', '--no-build', '--no-launch-profile'],
    watchlistEnv,
  );

  const frontendDev = resolveNpmInvocation([
    '--prefix', 'frontend', 'run', 'dev', '--', '--port', String(config.frontendPort), '--strictPort',
  ]);
  launchService(
    'Frontend',
    '[frontend] ',
    frontendDev.command,
    frontendDev.args,
    {
      VITE_DEV_AUTH_PROXY_TARGET: config.authUrl,
      VITE_DEV_WATCHLIST_PROXY_TARGET: config.watchlistUrl,
    },
  );

  try {
    console.log('[setup] Waiting for AuthApi, MovieWatchlistApi, and Frontend to become ready...');
    await Promise.all([
      waitForHttpReady(`${config.authUrl}/api/auth/me`, { label: 'AuthApi' }),
      waitForHttpReady(`${config.watchlistUrl}/api/watchlist`, { label: 'MovieWatchlistApi' }),
      waitForHttpReady(config.frontendUrl, { label: 'Frontend' }),
    ]);

    if (config.autoSeed) {
      await seedDemo({
        authUrl: config.authUrl,
        watchlistUrl: config.watchlistUrl,
        demoEmail: config.demoEmail,
        demoPassword: config.demoPassword,
      });
    }

    printReadyBanner(config);
  } catch (error) {
    console.error(`\n[setup] Startup failed: ${error instanceof Error ? error.message : String(error)}`);
    await shutdown(1);
  }
}

try {
  await main();
} catch (error) {
  console.error(`[setup] ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}
```

- [ ] **Step 2: Implement `scripts/verify.mjs`**

```javascript
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const IS_WINDOWS = process.platform === 'win32';

function resolveNpmInvocation(args) {
  if (process.env.npm_execpath && fs.existsSync(process.env.npm_execpath)) {
    return { command: process.execPath, args: [process.env.npm_execpath, ...args] };
  }
  if (IS_WINDOWS) {
    return { command: 'cmd.exe', args: ['/d', '/s', '/c', 'npm', ...args] };
  }
  return { command: 'npm', args };
}

function npmStep(label, args) {
  return { label, ...resolveNpmInvocation(args) };
}

const steps = [
  { label: 'Backend build & tests (.NET)', command: 'dotnet', args: ['test', 'services/Ballastlane.slnx', '--nologo'] },
  npmStep('Onboarding script tests (Node)', ['run', 'test:scripts']),
  ...(fs.existsSync(path.join(REPO_ROOT, 'frontend', 'node_modules'))
    ? []
    : [npmStep('Install frontend dependencies', ['--prefix', 'frontend', 'install'])]),
  npmStep('Frontend typecheck', ['--prefix', 'frontend', 'run', 'typecheck']),
  npmStep('Frontend lint', ['--prefix', 'frontend', 'run', 'lint']),
  npmStep('Frontend unit & flow tests', ['--prefix', 'frontend', 'run', 'test']),
  npmStep('Frontend production build', ['--prefix', 'frontend', 'run', 'build']),
];

for (const step of steps) {
  console.log(`\n==> ${step.label}`);
  const result = spawnSync(step.command, step.args, {
    cwd: REPO_ROOT,
    stdio: 'inherit',
  });

  if (result.error) {
    console.error(`Failed to run "${step.label}": ${result.error.message}`);
    process.exit(1);
  }
  if (result.status !== 0) {
    console.error(`Step "${step.label}" failed with exit code ${result.status}.`);
    process.exit(result.status ?? 1);
  }
}

console.log('\nAll backend, frontend, and script verification checks passed.');
```

- [ ] **Step 3: Run `npm run verify` to confirm the verification runner works end-to-end**

Run: `npm run verify`
Expected: PASS — all backend tests, script tests, frontend typecheck, lint, Vitest suite, and Vite production build succeed.

- [ ] **Step 4: Commit**

```bash
git add scripts/start.mjs scripts/verify.mjs
git commit -m "feat(scripts): add cross-platform start and verify orchestrators"
```

---

### Task 4: Optional Docker Compose Stack

**Files:**
- Create: `.dockerignore`
- Create: `services/Auth/Dockerfile`
- Create: `services/MovieWatchlist/Dockerfile`
- Create: `frontend/nginx.conf`
- Create: `frontend/Dockerfile`
- Create: `docker-compose.yml`

**Interfaces:**
- Consumes: `scripts/seed-demo.mjs` (`--wait`), `frontend/package.json`, `services/Auth/src/**`, `services/MovieWatchlist/src/**`.
- Produces: Optional `docker compose up --build` exposing the same-origin web app on `http://localhost:${FRONTEND_PORT:-5173}` with auto-seeded demo data and isolated SQLite volumes.

- [ ] **Step 1: Create root `.dockerignore`**

```dockerignore
.git
.idea
.vs
.vscode
.env
.env.*
!.env.example
**/bin
**/obj
**/node_modules
frontend/dist
frontend/coverage
*.db
*.db-shm
*.db-wal
*.db-journal
*.sqlite*
docs
```

- [ ] **Step 2: Create `services/Auth/Dockerfile`**

```dockerfile
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src

COPY services/Auth/src/Ballastlane.Auth.Domain/Ballastlane.Auth.Domain.csproj services/Auth/src/Ballastlane.Auth.Domain/
COPY services/Auth/src/Ballastlane.Auth.Application/Ballastlane.Auth.Application.csproj services/Auth/src/Ballastlane.Auth.Application/
COPY services/Auth/src/Ballastlane.Auth.Infrastructure/Ballastlane.Auth.Infrastructure.csproj services/Auth/src/Ballastlane.Auth.Infrastructure/
COPY services/Auth/src/Ballastlane.Auth.Api/Ballastlane.Auth.Api.csproj services/Auth/src/Ballastlane.Auth.Api/

RUN dotnet restore services/Auth/src/Ballastlane.Auth.Api/Ballastlane.Auth.Api.csproj

COPY services/Auth/src/ services/Auth/src/
RUN dotnet publish services/Auth/src/Ballastlane.Auth.Api/Ballastlane.Auth.Api.csproj -c Release -o /app/publish --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS runtime
WORKDIR /app

RUN mkdir -p /data && chown -R app:app /data
COPY --from=build /app/publish ./

USER app
EXPOSE 8080
ENV ASPNETCORE_URLS=http://+:8080

ENTRYPOINT ["dotnet", "Ballastlane.Auth.Api.dll"]
```

- [ ] **Step 3: Create `services/MovieWatchlist/Dockerfile`**

```dockerfile
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src

COPY services/MovieWatchlist/src/Ballastlane.MovieWatchlist.Domain/Ballastlane.MovieWatchlist.Domain.csproj services/MovieWatchlist/src/Ballastlane.MovieWatchlist.Domain/
COPY services/MovieWatchlist/src/Ballastlane.MovieWatchlist.Application/Ballastlane.MovieWatchlist.Application.csproj services/MovieWatchlist/src/Ballastlane.MovieWatchlist.Application/
COPY services/MovieWatchlist/src/Ballastlane.MovieWatchlist.Infrastructure/Ballastlane.MovieWatchlist.Infrastructure.csproj services/MovieWatchlist/src/Ballastlane.MovieWatchlist.Infrastructure/
COPY services/MovieWatchlist/src/Ballastlane.MovieWatchlist.Api/Ballastlane.MovieWatchlist.Api.csproj services/MovieWatchlist/src/Ballastlane.MovieWatchlist.Api/

RUN dotnet restore services/MovieWatchlist/src/Ballastlane.MovieWatchlist.Api/Ballastlane.MovieWatchlist.Api.csproj

COPY services/MovieWatchlist/src/ services/MovieWatchlist/src/
RUN dotnet publish services/MovieWatchlist/src/Ballastlane.MovieWatchlist.Api/Ballastlane.MovieWatchlist.Api.csproj -c Release -o /app/publish --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS runtime
WORKDIR /app

RUN mkdir -p /data && chown -R app:app /data
COPY --from=build /app/publish ./

USER app
EXPOSE 8080
ENV ASPNETCORE_URLS=http://+:8080

ENTRYPOINT ["dotnet", "Ballastlane.MovieWatchlist.Api.dll"]
```

- [ ] **Step 4: Create `frontend/nginx.conf` and `frontend/Dockerfile`**

Write `frontend/nginx.conf`:
```nginx
server {
    listen 80;
    server_name _;

    root /usr/share/nginx/html;
    index index.html;

    location /api/auth {
        proxy_pass http://auth:8080;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location /api/watchlist {
        proxy_pass http://watchlist:8080;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location /api/movies {
        proxy_pass http://watchlist:8080;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location / {
        try_files $uri $uri/ /index.html;
    }
}
```

Write `frontend/Dockerfile`:
```dockerfile
FROM node:22-alpine AS build
WORKDIR /app

COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci

COPY frontend/ ./
RUN npm run build

FROM nginx:alpine AS runtime
COPY frontend/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80
```

- [ ] **Step 5: Create `docker-compose.yml`**

```yaml
services:
  auth:
    build:
      context: .
      dockerfile: services/Auth/Dockerfile
    ports:
      - "${AUTH_PORT:-5101}:8080"
    environment:
      ASPNETCORE_ENVIRONMENT: Development
      ConnectionStrings__AppDb: Data Source=/data/ballastlane.db
      Auth__Jwt__Issuer: ballastlane
      Auth__Jwt__Audience: ballastlane-clients
      # Local-evaluation fallback key (32 bytes base64). Override JWT_SIGNING_KEY_BASE64 in .env outside local demos.
      Auth__Jwt__SigningKeyBase64: ${JWT_SIGNING_KEY_BASE64:-YmFsbGFzdGxhbmUtbG9jYWwtZGVtby1qd3Qtc2lnbmluZy1rZXktMzItYnl0ZXM=}
    volumes:
      - auth-data:/data

  watchlist:
    build:
      context: .
      dockerfile: services/MovieWatchlist/Dockerfile
    ports:
      - "${WATCHLIST_PORT:-5269}:8080"
    environment:
      ASPNETCORE_ENVIRONMENT: Development
      ConnectionStrings__AppDb: Data Source=/data/movie-watchlist.db
      Auth__Jwt__Issuer: ballastlane
      Auth__Jwt__Audience: ballastlane-clients
      Auth__Jwt__SigningKeyBase64: ${JWT_SIGNING_KEY_BASE64:-YmFsbGFzdGxhbmUtbG9jYWwtZGVtby1qd3Qtc2lnbmluZy1rZXktMzItYnl0ZXM=}
      Omdb__ApiKey: ${OMDB_API_KEY:-}
    volumes:
      - watchlist-data:/data

  frontend:
    build:
      context: .
      dockerfile: frontend/Dockerfile
    ports:
      - "${FRONTEND_PORT:-5173}:80"
    depends_on:
      - auth
      - watchlist

  seed:
    image: node:22-alpine
    working_dir: /scripts
    command: ["node", "/scripts/seed-demo.mjs", "--wait"]
    environment:
      AUTH_URL: http://auth:8080
      WATCHLIST_URL: http://watchlist:8080
      DEMO_EMAIL: ${DEMO_EMAIL:-demo@ballastlane.local}
      DEMO_PASSWORD: ${DEMO_PASSWORD:-DemoPassphrase123!}
    volumes:
      - ./scripts:/scripts:ro
    depends_on:
      - auth
      - watchlist
    restart: "no"

volumes:
  auth-data:
  watchlist-data:
```

- [ ] **Step 6: Verify the local-demo fallback key decodes to >= 32 bytes and commit**

Run: `node -e "const buf = Buffer.from('YmFsbGFzdGxhbmUtbG9jYWwtZGVtby1qd3Qtc2lnbmluZy1rZXktMzItYnl0ZXM=', 'base64'); console.log('bytes:', buf.length); if (buf.length < 32) process.exit(1);"`
Expected: `bytes: 47` (exit code 0).

```bash
git add .dockerignore services/Auth/Dockerfile services/MovieWatchlist/Dockerfile frontend/nginx.conf frontend/Dockerfile docker-compose.yml
git commit -m "chore(docker): add optional Docker Compose stack for full-stack local run"
```

---

### Task 5: Evaluator-First `README.md` and Full End-to-End Verification

**Files:**
- Modify: `README.md`

**Interfaces:**
- Consumes: `npm start`, `npm run seed`, `npm run verify`, `.env.example`, `docker-compose.yml`.
- Produces: Clear top-down `README.md` with Quick Start, Reviewer Walkthrough, optional OMDb setup, optional Docker Compose, verification commands, and accurate architecture/API documentation.

- [ ] **Step 1: Rewrite `README.md` with evaluator-first structure and fix stale details**

Ensure `README.md` includes:
1. Short overview of the 3 components (`AuthApi`, `MovieWatchlistApi`, React SPA).
2. **Quick Start (Recommended — No Docker Required)**:
   - Prerequisites: `.NET 10 SDK` and `Node.js 20+`.
   - Single command: `npm start`
   - App URL (`http://localhost:5173`), auto-seeded demo credentials (`demo@ballastlane.local` / `DemoPassphrase123!`), Swagger UI (`http://localhost:5269/swagger`).
   - Optional OMDb live search setup: copy `.env.example` to `.env`, set `OMDB_API_KEY`, restart `npm start`.
3. **What to Try (2-Minute Reviewer Walkthrough)** (5 concrete steps).
4. **Alternative: Run with Docker Compose** (`docker compose up --build` -> `http://localhost:5173`, same credentials, noting local-demo fallback JWT key).
5. **Run All Tests & Verification**: `npm run verify` + individual commands (`dotnet test services/Ballastlane.slnx`, `npm run test:scripts`, `npm --prefix frontend run ...`).
6. **Architecture & Project Documentation**: Preserve links to `docs/`, vertical-slice & Clean Architecture notes, accurate frontend tech stack (`React + TypeScript + Vite + CSS Modules` — removing stale `Tailwind CSS v4`), accurate `1-hour` default configurable JWT expiration (replacing stale `15-minute`), accurate endpoint summary including `GET /api/movies/cover` and `year`/`director`/`posterUrl` metadata, CORS, deployment topologies, and manual multi-terminal instructions.

- [ ] **Step 2: Run full verification suite**

Run: `npm run verify`
Expected: PASS — backend tests, script tests, frontend typecheck, lint, Vitest tests, and production build all exit 0.

- [ ] **Step 3: Run live end-to-end smoke test of `npm start`**

In a single command (so local servers are reachable within the sandbox on Windows):
1. Start `node scripts/start.mjs` in the background.
2. Wait until `http://localhost:5173`, `http://localhost:5101/api/auth/me`, and `http://localhost:5269/api/watchlist` are up and the Ready banner appears.
3. Verify `GET http://localhost:5173` returns HTTP `200` containing `<div id="root">`.
4. Verify `POST http://localhost:5173/api/auth/login` with `demo@ballastlane.local` / `DemoPassphrase123!` returns HTTP `200` with `accessToken` (exercising the Vite proxy -> `AuthApi`).
5. Verify `GET http://localhost:5173/api/watchlist` with `Authorization: Bearer <token>` returns HTTP `200` with 5 seeded movies (exercising the Vite proxy -> `MovieWatchlistApi` + JWT validation + auto-seed).
6. Stop `start.mjs` cleanly and verify ports `5101`, `5269`, and `5173` are released.

- [ ] **Step 4: Commit `README.md` and check clean `git status`**

```bash
git add README.md
git commit -m "docs(readme): add one-command quick start, Docker option, and reviewer walkthrough"
git status
```
