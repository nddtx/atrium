import type { Source } from '@atrium/shared';
import { and, eq } from 'drizzle-orm';
import type { Database } from '../client.ts';
import { meta, settings } from '../schema.ts';

export function createSettingsStore(db: Database) {
  return {
    list() {
      return db.select().from(settings).all();
    },
    set(key: string, value: unknown, source: Source): void {
      db.insert(settings)
        .values({ key, value, source })
        .onConflictDoUpdate({ target: [settings.key, settings.source], set: { value } })
        .run();
    },
    remove(key: string, source: Source): void {
      db.delete(settings)
        .where(and(eq(settings.key, key), eq(settings.source, source)))
        .run();
    },
    removeSource(source: Source): void {
      db.delete(settings).where(eq(settings.source, source)).run();
    },
  };
}

export function createMetaStore(db: Database) {
  return {
    get(key: string): string | undefined {
      return db.select().from(meta).where(eq(meta.key, key)).get()?.value;
    },
    set(key: string, value: string): void {
      db.insert(meta)
        .values({ key, value })
        .onConflictDoUpdate({ target: meta.key, set: { value } })
        .run();
    },
  };
}
