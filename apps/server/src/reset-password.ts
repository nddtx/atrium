/**
 * Command for a forgotten password. It also works while Atrium is running:
 *
 *   docker compose exec atrium node apps/server/dist/reset-password.js <username>
 */
import { existsSync } from 'node:fs';
import path from 'node:path';
import { resetPassword } from './auth/reset-password.ts';
import { DATABASE_FILE, openDatabase } from './db/client.ts';
import { createStores } from './db/stores/index.ts';
import { readEnv } from './env.ts';

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

const username = process.argv[2] ?? fail('Usage: reset-password <username>');
const file = path.join(readEnv(process.env).dataDir, DATABASE_FILE);
if (!existsSync(file)) fail(`There is no database at ${file}`);

const stores = createStores(openDatabase(file));
const password = await resetPassword(stores, username);
if (!password) {
  const names = stores.users.list().map((user) => user.username);
  fail(`There is no user "${username}". Users: ${names.join(', ')}`);
}
console.log(`New password for ${username}: ${password}`);
console.log('Sign in and change it under your account menu.');
