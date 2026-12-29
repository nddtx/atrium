import { and, asc, desc, eq, lt, lte, ne } from 'drizzle-orm';
import type { Database } from '../client.ts';
import { alertState, notifications } from '../schema.ts';

export type NotificationRow = typeof notifications.$inferSelect;
export type AlertStateRow = typeof alertState.$inferSelect;

export function createAlertStateStore(db: Database) {
  return {
    get(ruleId: string, serviceId: string): AlertStateRow | undefined {
      return db
        .select()
        .from(alertState)
        .where(and(eq(alertState.ruleId, ruleId), eq(alertState.serviceId, serviceId)))
        .get();
    },
    save(row: AlertStateRow): void {
      db.insert(alertState)
        .values(row)
        .onConflictDoUpdate({ target: [alertState.ruleId, alertState.serviceId], set: row })
        .run();
    },
    removeByService(serviceId: string): void {
      db.delete(alertState).where(eq(alertState.serviceId, serviceId)).run();
    },
  };
}

export function createNotificationStore(db: Database) {
  return {
    add(row: Omit<NotificationRow, 'id' | 'status' | 'attempts' | 'sentAt' | 'error'>): void {
      db.insert(notifications)
        .values({ ...row, status: 'pending' })
        .run();
    },
    list(limit: number): NotificationRow[] {
      return db.select().from(notifications).orderBy(desc(notifications.id)).limit(limit).all();
    },
    /** Takes the next notification that is due and marks it as being sent. */
    claimNext(now: number): NotificationRow | undefined {
      return db.transaction(() => {
        const row = db
          .select()
          .from(notifications)
          .where(and(eq(notifications.status, 'pending'), lte(notifications.nextAttemptAt, now)))
          .orderBy(asc(notifications.id))
          .limit(1)
          .get();
        if (row) {
          db.update(notifications)
            .set({ status: 'sending', attempts: row.attempts + 1 })
            .where(eq(notifications.id, row.id))
            .run();
          row.attempts += 1;
        }
        return row;
      });
    },
    update(id: number, patch: Partial<NotificationRow>): void {
      db.update(notifications).set(patch).where(eq(notifications.id, id)).run();
    },
    /** Closes notifications that were being sent when the server stopped. They may have arrived, so they are not repeated. */
    failInterrupted(): void {
      db.update(notifications)
        .set({ status: 'failed', error: 'The server stopped while sending. Delivery is unknown.' })
        .where(eq(notifications.status, 'sending'))
        .run();
    },
    removeOlderThan(at: number): void {
      db.delete(notifications)
        .where(and(lt(notifications.createdAt, at), ne(notifications.status, 'pending')))
        .run();
    },
  };
}
