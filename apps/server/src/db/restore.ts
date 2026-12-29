import DatabaseDriver from 'better-sqlite3';
import { HttpError } from '../lib/errors.ts';
import { type Database, openDatabase } from './client.ts';

const quote = (name: string) => `"${name.replaceAll('"', '""')}"`;

/** Tables that a restore leaves alone. Dropping the sessions signs everyone out. */
const skippedTables = new Set(['__drizzle_migrations', 'sessions']);

export function migrationCount(db: Database): number {
  const row = db.$client.prepare('SELECT count(*) AS count FROM __drizzle_migrations').get();
  return (row as { count: number }).count;
}

/** Checks a database file from a backup and brings it up to the current schema. */
export function prepareRestoredDatabase(file: string): void {
  try {
    const sqlite = new DatabaseDriver(file, { fileMustExist: true });
    const result = sqlite.pragma('integrity_check', { simple: true });
    sqlite.close();
    if (result !== 'ok') throw new Error(String(result));
    openDatabase(file).$client.close();
  } catch {
    throw new HttpError(400, 'The database in this backup is damaged');
  }
}

/**
 * Replaces all rows with those of another database file that has the same schema.
 * It runs in one transaction, so a failure leaves the current data as it was.
 */
export function copyDatabaseFrom(db: Database, file: string): void {
  const sqlite = db.$client;
  sqlite.pragma('foreign_keys = OFF');
  sqlite.prepare('ATTACH DATABASE ? AS restored').run(file);
  try {
    sqlite.transaction(() => {
      const tables = sqlite
        .prepare(
          "SELECT name FROM main.sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'",
        )
        .all() as { name: string }[];
      for (const { name } of tables) {
        if (name === 'sessions') sqlite.exec('DELETE FROM main.sessions');
        if (skippedTables.has(name)) continue;
        const columns = (sqlite.pragma(`table_info(${quote(name)})`) as { name: string }[])
          .map((column) => quote(column.name))
          .join(', ');
        sqlite.exec(`DELETE FROM main.${quote(name)}`);
        sqlite.exec(
          `INSERT INTO main.${quote(name)} (${columns}) SELECT ${columns} FROM restored.${quote(name)}`,
        );
      }
    })();
  } finally {
    sqlite.exec('DETACH DATABASE restored');
    sqlite.pragma('foreign_keys = ON');
  }
}
