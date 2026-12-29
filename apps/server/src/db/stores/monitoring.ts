import type { CheckSample } from '@atrium/shared';
import { and, asc, desc, eq, gte, lt, sql } from 'drizzle-orm';
import type { Database } from '../client.ts';
import { checkHourly, checkResults, serviceEvents, serviceState } from '../schema.ts';

export type ServiceStateRow = typeof serviceState.$inferSelect;

export interface HourlyTotals {
  total: number;
  up: number;
}

export function createMonitoringStore(db: Database) {
  return {
    getState(serviceId: string): ServiceStateRow | undefined {
      return db.select().from(serviceState).where(eq(serviceState.serviceId, serviceId)).get();
    },
    saveState(row: ServiceStateRow): void {
      db.insert(serviceState)
        .values(row)
        .onConflictDoUpdate({ target: serviceState.serviceId, set: row })
        .run();
    },
    removeState(serviceId: string): void {
      db.delete(serviceState).where(eq(serviceState.serviceId, serviceId)).run();
    },

    addResult(serviceId: string, sample: CheckSample): void {
      db.insert(checkResults)
        .values({ serviceId, ...sample })
        .run();
    },
    /** Adds one check to the totals of its hour. */
    addToHour(serviceId: string, hour: number, ok: boolean, latencyMs: number): void {
      const up = ok ? 1 : 0;
      const latencySum = ok ? latencyMs : 0;
      db.insert(checkHourly)
        .values({ serviceId, hour, total: 1, up, latencySum })
        .onConflictDoUpdate({
          target: [checkHourly.serviceId, checkHourly.hour],
          set: {
            total: sql`${checkHourly.total} + 1`,
            up: sql`${checkHourly.up} + ${up}`,
            latencySum: sql`${checkHourly.latencySum} + ${latencySum}`,
          },
        })
        .run();
    },
    /** The latest results, oldest first. */
    recentResults(serviceId: string, limit: number): CheckSample[] {
      return db
        .select({ at: checkResults.at, ok: checkResults.ok, latencyMs: checkResults.latencyMs })
        .from(checkResults)
        .where(eq(checkResults.serviceId, serviceId))
        .orderBy(desc(checkResults.at))
        .limit(limit)
        .all()
        .reverse();
    },
    resultsSince(serviceId: string, since: number): CheckSample[] {
      return db
        .select({ at: checkResults.at, ok: checkResults.ok, latencyMs: checkResults.latencyMs })
        .from(checkResults)
        .where(and(eq(checkResults.serviceId, serviceId), gte(checkResults.at, since)))
        .orderBy(asc(checkResults.at))
        .all();
    },
    hoursSince(serviceId: string, since: number) {
      return db
        .select()
        .from(checkHourly)
        .where(and(eq(checkHourly.serviceId, serviceId), gte(checkHourly.hour, since)))
        .orderBy(asc(checkHourly.hour))
        .all();
    },

    addEvent(serviceId: string, at: number, state: 'up' | 'down', message: string): void {
      db.insert(serviceEvents).values({ serviceId, at, state, message }).run();
    },
    eventsSince(serviceId: string, since: number, limit = 100) {
      return db
        .select()
        .from(serviceEvents)
        .where(and(eq(serviceEvents.serviceId, serviceId), gte(serviceEvents.at, since)))
        .orderBy(desc(serviceEvents.at))
        .limit(limit)
        .all();
    },

    removeOldHistory(rawBefore: number, hourlyBefore: number): void {
      db.delete(checkResults).where(lt(checkResults.at, rawBefore)).run();
      db.delete(checkHourly).where(lt(checkHourly.hour, hourlyBefore)).run();
      db.delete(serviceEvents).where(lt(serviceEvents.at, hourlyBefore)).run();
    },
  };
}
