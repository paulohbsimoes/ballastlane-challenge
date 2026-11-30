import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Parses dotenv-formatted text into key/value string pairs.
 * @param {string} content
 * @returns {Record<string, string>}
 */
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

/**
 * Loads variables from a .env file into targetEnv without overriding existing keys.
 * @param {string} filePath
 * @param {Record<string, string | undefined>} [targetEnv]
 * @returns {Record<string, string | undefined>}
 */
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

  const trimmed = rawValue.trim();
  if (!/^\d+$/.test(trimmed)) {
    throw new Error(`${name} must be a valid port between 1 and 65535 (received "${rawValue}").`);
  }

  const parsed = Number(trimmed);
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
  if (decoded.length < 32 || decoded.toString('base64') !== trimmed) {
    throw new Error('JWT_SIGNING_KEY_BASE64 must decode to at least 32 bytes of valid base64.');
  }

  return {
    key: trimmed,
    generated: false,
  };
}

/**
 * Resolves runtime configuration for all local services from environment variables.
 * @param {string} repoRoot
 * @param {Record<string, string | undefined>} [env]
 */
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
