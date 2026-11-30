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
  const repoRoot = path.join(os.tmpdir(), 'example-repo');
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
  const config = resolveRuntimeConfig(path.join(os.tmpdir(), 'example-repo'), {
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

test('resolveRuntimeConfig rejects invalid ports and invalid or short JWT signing keys', () => {
  for (const invalidPort of ['not-a-port', '0', '65536', '0x13ed', '5e3']) {
    assert.throws(
      () => resolveRuntimeConfig(process.cwd(), { AUTH_PORT: invalidPort }),
      /AUTH_PORT must be a valid port/,
    );
  }

  assert.throws(
    () => resolveRuntimeConfig(process.cwd(), { JWT_SIGNING_KEY_BASE64: Buffer.from('short').toString('base64') }),
    /JWT_SIGNING_KEY_BASE64 must decode to at least 32 bytes/,
  );

  const unpaddedKey = Buffer.alloc(32, 7).toString('base64').replace(/=+$/, '');
  assert.throws(
    () => resolveRuntimeConfig(process.cwd(), { JWT_SIGNING_KEY_BASE64: unpaddedKey }),
    /JWT_SIGNING_KEY_BASE64 must decode to at least 32 bytes/,
  );

  const invalidCharsKey = `${Buffer.alloc(32, 7).toString('base64').slice(0, -2)}!@`;
  assert.throws(
    () => resolveRuntimeConfig(process.cwd(), { JWT_SIGNING_KEY_BASE64: invalidCharsKey }),
    /JWT_SIGNING_KEY_BASE64 must decode to at least 32 bytes/,
  );
});
