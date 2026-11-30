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
