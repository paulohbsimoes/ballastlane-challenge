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

/**
 * Polls an HTTP endpoint until it responds with a status code below 500 or times out.
 * @param {string} url
 * @param {{ timeoutMs?: number, intervalMs?: number, label?: string }} [options]
 */
export async function waitForHttpReady(url, { timeoutMs = 60_000, intervalMs = 500, label = url } = {}) {
  const deadline = Date.now() + timeoutMs;
  let lastError = 'no response';

  while (Date.now() < deadline) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(3_000) });
      const { status } = response;
      await response.body?.cancel().catch(() => {});
      if (status < 500) {
        return;
      }
      lastError = `HTTP ${status}`;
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

/**
 * Idempotently registers the demo account and seeds the 5 demo watchlist movies.
 * @param {{
 *   authUrl: string,
 *   watchlistUrl: string,
 *   demoEmail: string,
 *   demoPassword: string,
 *   wait?: boolean,
 *   timeoutMs?: number,
 *   intervalMs?: number,
 *   log?: (msg: string) => void,
 * }} options
 */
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
    await registerResponse.body?.cancel().catch(() => {});
    accountCreated = true;
    log(`[seed] Created demo account: ${demoEmail}`);
  } else if (registerResponse.status === 409) {
    await registerResponse.body?.cancel().catch(() => {});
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

      await updateResponse.body?.cancel().catch(() => {});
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
