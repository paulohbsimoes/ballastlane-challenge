import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveNpmInvocation } from './lib/npm.mjs';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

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
