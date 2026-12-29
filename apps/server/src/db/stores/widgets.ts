import type { Placement } from '@atrium/shared';
import { asc, eq } from 'drizzle-orm';
import type { Database } from '../client.ts';
import { widgets } from '../schema.ts';

export type WidgetRow = typeof widgets.$inferSelect;

export function createWidgetStore(db: Database) {
  const readingOrder = [asc(widgets.y), asc(widgets.x), asc(widgets.id)];
  return {
    list(): WidgetRow[] {
      return db
        .select()
        .from(widgets)
        .orderBy(...readingOrder)
        .all();
    },
    listByPage(pageId: string): WidgetRow[] {
      return db
        .select()
        .from(widgets)
        .where(eq(widgets.pageId, pageId))
        .orderBy(...readingOrder)
        .all();
    },
    get(id: string): WidgetRow | undefined {
      return db.select().from(widgets).where(eq(widgets.id, id)).get();
    },
    has(id: string): boolean {
      return this.get(id) !== undefined;
    },
    insert(row: WidgetRow): void {
      db.insert(widgets).values(row).run();
    },
    update(id: string, patch: Partial<WidgetRow>): void {
      db.update(widgets).set(patch).where(eq(widgets.id, id)).run();
    },
    remove(id: string): void {
      db.delete(widgets).where(eq(widgets.id, id)).run();
    },
    removeByPage(pageId: string): void {
      db.delete(widgets).where(eq(widgets.pageId, pageId)).run();
    },
    saveLayout(placements: (Placement & { id: string })[]): void {
      db.transaction(() => {
        for (const { id, x, y, w, h } of placements) {
          db.update(widgets).set({ x, y, w, h }).where(eq(widgets.id, id)).run();
        }
      });
    },
  };
}
