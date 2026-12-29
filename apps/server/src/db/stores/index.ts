import { eq } from 'drizzle-orm';
import type { Database } from '../client.ts';
import {
  alertRules,
  bookmarkGroups,
  channels,
  maintenanceWindows,
  pages,
  services,
  settings,
  users,
} from '../schema.ts';
import { createAuditStore, createSessionStore, createUserStore } from './accounts.ts';
import { createAlertStateStore, createNotificationStore } from './alerting.ts';
import { createItemStore } from './items.ts';
import { createMonitoringStore } from './monitoring.ts';
import { createMetaStore, createSettingsStore } from './settings.ts';
import { createWidgetStore } from './widgets.ts';

/**
 * All database access goes through these stores. To support another database, provide the same
 * functions on top of it. Nothing outside src/db knows about SQL or Drizzle.
 */
export function createStores(db: Database) {
  const settingsStore = createSettingsStore(db);
  return {
    users: createUserStore(db),
    sessions: createSessionStore(db),
    audit: createAuditStore(db),
    settings: settingsStore,
    meta: createMetaStore(db),
    pages: createItemStore(db, pages),
    widgets: createWidgetStore(db),
    services: createItemStore(db, services),
    bookmarkGroups: createItemStore(db, bookmarkGroups),
    channels: createItemStore(db, channels),
    alertRules: createItemStore(db, alertRules),
    maintenance: createItemStore(db, maintenanceWindows),
    monitoring: createMonitoringStore(db),
    alertState: createAlertStateStore(db),
    notifications: createNotificationStore(db),
    /** Makes every item from config.yaml editable in the UI. Settings keep their current value. */
    detachFromFile(): void {
      db.transaction(() => {
        for (const row of db.select().from(settings).where(eq(settings.source, 'file')).all()) {
          settingsStore.set(row.key, row.value, 'ui');
        }
        settingsStore.removeSource('file');
        const tables = [
          pages,
          services,
          bookmarkGroups,
          channels,
          alertRules,
          maintenanceWindows,
          users,
        ];
        for (const table of tables) {
          db.update(table as typeof services)
            .set({ source: 'ui' })
            .run();
        }
      });
    },
    /** Runs `work` atomically. Store calls inside it take part in the transaction. */
    transaction: <T>(work: () => T): T => db.transaction(work),
  };
}

export type Stores = ReturnType<typeof createStores>;
