export const DEV_JWT_SECRET = 'dev-only-change-me-in-production';

export type NodeEnv = 'development' | 'test' | 'production';

export interface AppConfig {
  nodeEnv: NodeEnv;
  port: number;
  dbPath: string;
  jwtSecret: string;
  jwtExpiresIn: string;
  isDefaultJwtSecret: boolean;
}

function parseNodeEnv(raw?: string): NodeEnv {
  if (raw === 'production' || raw === 'test' || raw === 'development') {
    return raw;
  }
  return 'development';
}

function parsePort(raw?: string): number {
  if (!raw) return 3000;
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 65535) {
    throw new Error(`Invalid PORT value: ${raw}`);
  }
  return parsed;
}

export function loadConfig(
  env: NodeJS.ProcessEnv = process.env,
  overrides: Partial<AppConfig> = {},
): AppConfig {
  const nodeEnv = overrides.nodeEnv ?? parseNodeEnv(env.NODE_ENV);
  const jwtSecret = (overrides.jwtSecret ?? env.JWT_SECRET)?.trim() || DEV_JWT_SECRET;
  const isDefaultJwtSecret = jwtSecret === DEV_JWT_SECRET;

  if (nodeEnv === 'production' && (isDefaultJwtSecret || jwtSecret.length < 16)) {
    throw new Error(
      'JWT_SECRET must be set to a non-default string of at least 16 characters in production',
    );
  }

  return {
    nodeEnv,
    port: overrides.port ?? parsePort(env.PORT),
    dbPath: overrides.dbPath ?? (env.DB_PATH?.trim() || './data/tasks.sqlite'),
    jwtSecret,
    jwtExpiresIn: (overrides.jwtExpiresIn ?? env.JWT_EXPIRES_IN)?.trim() || '24h',
    isDefaultJwtSecret,
  };
}
