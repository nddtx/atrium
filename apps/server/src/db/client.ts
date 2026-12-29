import path from 'node:path';
import DatabaseDriver from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import * as schema from './schema.ts';

export const DATABASE_FILE = 'atrium.db';

/** Works both from src/db and from the bundled dist folder. */
function migrationsFolder(): string {
  const fromSource = import.meta.dirname.endsWith('db');
  return path.join(import.meta.dirname, fromSource ? '../../drizzle' : '../drizzle');
}

/** Opens the database file, or an in-memory database for tests, and applies pending migrations. */
export function openDatabase(file: string) {
  const sqlite = new DatabaseDriver(file);
  sqlite.pragma('journal_mode = WAL');
  sqlite.pragma('synchronous = NORMAL');
  sqlite.pragma('busy_timeout = 5000');
  const db = drizzle(sqlite, { schema });
  // Migrations that rebuild a table need foreign keys off, or they would cascade.
  sqlite.pragma('foreign_keys = OFF');
  migrate(db, { migrationsFolder: migrationsFolder() });
  sqlite.pragma('foreign_keys = ON');
  return db;
}

export type Database = ReturnType<typeof openDatabase>;
