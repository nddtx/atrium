/** Starts the built app with empty data. Playwright runs this before the tests. */
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { CONFIG_FILE, DATA_DIR, PORT } from './support.ts';

const server = path.join(import.meta.dirname, '../apps/server/dist/index.js');
if (!existsSync(server)) throw new Error('Run "npm run build" before the browser tests');

rmSync(DATA_DIR, { recursive: true, force: true });
mkdirSync(DATA_DIR, { recursive: true });
Object.assign(process.env, {
  ATRIUM_HOST: '127.0.0.1',
  ATRIUM_PORT: String(PORT),
  ATRIUM_DATA_DIR: DATA_DIR,
  ATRIUM_CONFIG_FILE: CONFIG_FILE,
  ATRIUM_LOG_LEVEL: 'warn',
});
await import(pathToFileURL(server).href);
