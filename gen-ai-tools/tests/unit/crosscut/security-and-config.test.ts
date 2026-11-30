import { describe, expect, it } from 'vitest';
import { DEV_JWT_SECRET, loadConfig } from '../../../src/crosscut/config.js';
import { ScryptPasswordHasher } from '../../../src/crosscut/security/scrypt-password-hasher.js';
import { JwtTokenService } from '../../../src/crosscut/security/jwt-token-service.js';
import { SystemClock } from '../../../src/crosscut/system/system-clock.js';
import { UuidGenerator } from '../../../src/crosscut/system/uuid-generator.js';

describe('loadConfig', () => {
  it('returns safe development defaults and disables seeding in test and production envs by default', () => {
    const dev = loadConfig({ NODE_ENV: 'development' });
    expect(dev.port).toBe(3000);
    expect(dev.dbPath).toBe('./data/tasks.sqlite');
    expect(dev.jwtSecret).toBe(DEV_JWT_SECRET);
    expect(dev.isDefaultJwtSecret).toBe(true);
    expect(dev.seedDemoData).toBe(true);

    const devBlankSeed = loadConfig({ NODE_ENV: 'development', SEED_DEMO_DATA: '   ' });
    expect(devBlankSeed.seedDemoData).toBe(true);

    const test = loadConfig({ NODE_ENV: 'test' });
    expect(test.seedDemoData).toBe(false);

    const prod = loadConfig({
      NODE_ENV: 'production',
      JWT_SECRET: 'super-secure-production-secret-key',
    });
    expect(prod.seedDemoData).toBe(false);
    expect(prod.isDefaultJwtSecret).toBe(false);

    const prodExplicitSeed = loadConfig({
      NODE_ENV: 'production',
      JWT_SECRET: 'super-secure-production-secret-key',
      SEED_DEMO_DATA: 'true',
    });
    expect(prodExplicitSeed.seedDemoData).toBe(true);
  });

  it('throws in production when JWT_SECRET is missing, short, or equal to dev default', () => {
    expect(() => loadConfig({ NODE_ENV: 'production' })).toThrow(/JWT_SECRET/);
    expect(() => loadConfig({ NODE_ENV: 'production', JWT_SECRET: 'short' })).toThrow(/JWT_SECRET/);
    expect(() =>
      loadConfig({ NODE_ENV: 'production', JWT_SECRET: DEV_JWT_SECRET }),
    ).toThrow(/JWT_SECRET/);

    const prod = loadConfig({
      NODE_ENV: 'production',
      JWT_SECRET: 'super-secure-production-secret-key',
      PORT: '8080',
    });
    expect(prod.port).toBe(8080);
    expect(prod.jwtSecret).toBe('super-secure-production-secret-key');
  });

  it('validates merged env and overrides and recomputes isDefaultJwtSecret', () => {
    expect(() => loadConfig({}, { nodeEnv: 'production' })).toThrow(/JWT_SECRET/);

    const mergedProd = loadConfig(
      { NODE_ENV: 'production' },
      { jwtSecret: 'super-secure-production-secret-key' },
    );
    expect(mergedProd.nodeEnv).toBe('production');
    expect(mergedProd.isDefaultJwtSecret).toBe(false);
    expect(mergedProd.seedDemoData).toBe(false);

    const overriddenToDevSecret = loadConfig(
      { NODE_ENV: 'development', JWT_SECRET: 'custom-secret-key-123456' },
      { jwtSecret: DEV_JWT_SECRET },
    );
    expect(overriddenToDevSecret.isDefaultJwtSecret).toBe(true);
  });
});

describe('ScryptPasswordHasher', () => {
  it('hashes with unique salt and verifies matching vs non-matching passwords', async () => {
    const hasher = new ScryptPasswordHasher();
    const hash1 = await hasher.hash('password123');
    const hash2 = await hasher.hash('password123');

    expect(hash1).not.toBe(hash2);
    expect(await hasher.verify('password123', hash1)).toBe(true);
    expect(await hasher.verify('wrong-password', hash1)).toBe(false);
    expect(await hasher.verify('password123', 'malformed-hash')).toBe(false);
  });
});

describe('JwtTokenService', () => {
  it('signs and verifies payloads and returns null on wrong secret or expired token', () => {
    const service = new JwtTokenService('test-secret-key-1234', '1h');
    const token = service.sign({ userId: 'u-1', email: 'alice@example.com' });

    expect(service.verify(token)).toEqual({ userId: 'u-1', email: 'alice@example.com' });

    const otherSecret = new JwtTokenService('different-secret-key', '1h');
    expect(otherSecret.verify(token)).toBeNull();

    const expiredService = new JwtTokenService('test-secret-key-1234', '-1s');
    const expiredToken = expiredService.sign({ userId: 'u-1', email: 'alice@example.com' });
    expect(service.verify(expiredToken)).toBeNull();
  });
});

describe('System adapters', () => {
  it('generates valid ISO timestamps and UUIDs', () => {
    const iso = new SystemClock().nowIso();
    expect(Number.isNaN(Date.parse(iso))).toBe(false);

    const uuid = new UuidGenerator().next();
    expect(uuid).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );
  });
});
