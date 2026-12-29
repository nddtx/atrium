import type { Source } from '@atrium/shared';
import { asc, eq, max } from 'drizzle-orm';
import type { Database } from '../client.ts';
import type {
  alertRules,
  bookmarkGroups,
  channels,
  maintenanceWindows,
  pages,
  services,
} from '../schema.ts';

/** Tables whose rows have an id, a position and a source, and which config.yaml can define. */
type ItemTable =
  | typeof services
  | typeof bookmarkGroups
  | typeof pages
  | typeof channels
  | typeof alertRules
  | typeof maintenanceWindows;

/**
 * List, read and write operations that work the same for all item tables.
 * The casts keep Drizzle's per-table types out of the shared code. Callers get exact types.
 */
export function createItemStore<T extends ItemTable>(db: Database, itemTable: T) {
  type Row = T['$inferSelect'];
  type NewRow = Omit<Row, 'position' | 'source'> & { position?: number; source?: Source };
  const table = itemTable as typeof services;

  function nextPosition(): number {
    const row = db
      .select({ last: max(table.position) })
      .from(table)
      .get();
    return (row?.last ?? -1) + 1;
  }

  return {
    list(): Row[] {
      return db.select().from(table).orderBy(asc(table.position), asc(table.id)).all() as Row[];
    },

    get(id: string): Row | undefined {
      return db.select().from(table).where(eq(table.id, id)).get() as Row | undefined;
    },

    has(id: string): boolean {
      return db.select({ id: table.id }).from(table).where(eq(table.id, id)).get() !== undefined;
    },

    /** Adds a row at the end of the list unless a position is given. */
    insert(row: NewRow): void {
      const complete = { position: nextPosition(), source: 'ui', ...row };
      db.insert(table)
        .values(complete as never)
        .run();
    },

    update(id: string, patch: Partial<Row>): void {
      db.update(table)
        .set(patch as never)
        .where(eq(table.id, id))
        .run();
    },

    remove(id: string): void {
      db.delete(table).where(eq(table.id, id)).run();
    },

    /** Stores the order of `ids`. Rows that are not listed follow in their current order. */
    reorder(ids: string[]): void {
      const listed = new Set(ids);
      const others = this.list()
        .map((row) => row.id)
        .filter((id) => !listed.has(id));
      db.transaction(() => {
        [...ids, ...others].forEach((id, position) => {
          db.update(table).set({ position }).where(eq(table.id, id)).run();
        });
      });
    },
  };
}

export type ItemStore<T extends ItemTable> = ReturnType<typeof createItemStore<T>>;
