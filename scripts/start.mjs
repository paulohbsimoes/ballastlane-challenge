import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';
import { loadDotEnv, resolveRuntimeConfig } from './lib/env.mjs';
import { resolveNpmInvocation } from './lib/npm.mjs';
import { seedDemo, waitForHttpReady } from './seed-demo.mjs';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const IS_WINDOWS = process.platform === 'win32';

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
  if (!child || !child.pid || child.exitCode !== null || child.killed) {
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
      process.kill(-child.pid, 'SIGTERM');
    } catch {
      try {
        child.kill('SIGTERM');
      } catch {
        finish();
        return;
      }
    }

    setTimeout(() => {
      if (!settled) {
        try {
          process.kill(-child.pid, 'SIGKILL');
        } catch {
          try {
            child.kill('SIGKILL');
          } catch {
            // Process already exited
          }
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
      ...(!IS_WINDOWS ? { detached: true } : {}),
    });

    pipePrefixed(child.stdout, prefix, (chunk) => process.stdout.write(chunk));
    pipePrefixed(child.stderr, prefix, (chunk) => process.stderr.write(chunk));

    child.on('error', (error) => {
      if (shuttingDown) return;
      console.error(`\n[setup] Failed to start ${name}: ${error.message}`);
      void shutdown(1);
    });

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
