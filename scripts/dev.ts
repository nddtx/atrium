/** Runs the API server and the Vite dev server together. Data goes to .dev/. */
import { type ChildProcess, spawn } from 'node:child_process';
import path from 'node:path';

const root = path.join(import.meta.dirname, '..');
const env = {
  ...process.env,
  ATRIUM_HOST: '127.0.0.1',
  ATRIUM_PORT: process.env.ATRIUM_PORT ?? '3000',
  ATRIUM_DATA_DIR: path.join(root, '.dev/data'),
  ATRIUM_CONFIG_FILE: path.join(root, '.dev/config.yaml'),
};

function run(folder: string, args: string[]): ChildProcess {
  return spawn(process.execPath, args, { cwd: path.join(root, folder), env, stdio: 'inherit' });
}

const children = [
  run('apps/server', ['--watch', '--watch-preserve-output', 'src/index.ts']),
  run('apps/web', [path.join(root, 'node_modules/vite/bin/vite.js')]),
];

function stop(): void {
  for (const child of children) child.kill();
}
for (const child of children) child.on('exit', stop);
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
