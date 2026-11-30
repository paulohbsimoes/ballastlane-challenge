import fs from 'node:fs';

/**
 * Resolves the platform-appropriate command and arguments to invoke npm.
 * @param {string[]} args
 * @returns {{ command: string, args: string[] }}
 */
export function resolveNpmInvocation(args) {
  if (process.env.npm_execpath && fs.existsSync(process.env.npm_execpath)) {
    return { command: process.execPath, args: [process.env.npm_execpath, ...args] };
  }
  if (process.platform === 'win32') {
    return { command: 'cmd.exe', args: ['/d', '/s', '/c', 'npm', ...args] };
  }
  return { command: 'npm', args };
}
