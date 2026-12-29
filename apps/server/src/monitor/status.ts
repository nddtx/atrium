import type { HistoryRange, ServiceHistory, ServiceStatus, Uptime } from '@atrium/shared';
import { isInMaintenance } from '../alerts/maintenance.ts';
import type { Stores } from '../db/stores/index.ts';
import { DAY, HOUR, MINUTE } from '../lib/time.ts';
import type { SettingsService } from '../settings.ts';

const RECENT_RESULTS = 40;
const rangeLength: Record<HistoryRange, number> = { day: DAY, week: 7 * DAY, month: 30 * DAY };

export const startOfHour = (at: number) => Math.floor(at / HOUR) * HOUR;

/** Computes what the UI shows about a service from the stored results. */
export class StatusReader {
  readonly #stores: Stores;
  readonly #settings: SettingsService;

  constructor(stores: Stores, settings: SettingsService) {
    this.#stores = stores;
    this.#settings = settings;
  }

  isInMaintenance(serviceId: string, at = Date.now()): boolean {
    const { timeZone } = this.#settings.values.general;
    return isInMaintenance(this.#stores.maintenance.list(), serviceId, at, timeZone);
  }

  /** The complete status, including the message that only editors may see. */
  status(service: { id: string; check: { type: string } }, now = Date.now()): ServiceStatus {
    const empty: ServiceStatus = {
      state: 'none',
      since: null,
      lastCheckAt: null,
      latencyMs: null,
      message: null,
      uptime: { day: null, week: null, month: null },
      recent: [],
    };
    if (service.check.type === 'none') return empty;

    const stored = this.#stores.monitoring.getState(service.id);
    const maintenance = this.isInMaintenance(service.id, now);
    if (!stored) return { ...empty, state: maintenance ? 'maintenance' : 'pending' };
    return {
      state: maintenance ? 'maintenance' : stored.state,
      since: stored.since,
      lastCheckAt: stored.lastCheckAt,
      latencyMs: stored.latencyMs,
      message: stored.message,
      uptime: this.#uptime(service.id, now),
      recent: this.#stores.monitoring.recentResults(service.id, RECENT_RESULTS),
    };
  }

  history(serviceId: string, range: HistoryRange, now = Date.now()): ServiceHistory {
    const since = now - rangeLength[range];
    const events = this.#stores.monitoring
      .eventsSince(serviceId, since)
      .map(({ at, state, message }) => ({ at, state, message }));
    const buckets =
      range === 'day'
        ? this.#rawBuckets(serviceId, since, 15 * MINUTE)
        : this.#stores.monitoring.hoursSince(serviceId, startOfHour(since)).map((row) => ({
            at: row.hour,
            total: row.total,
            up: row.up,
            latencyMs: row.up > 0 ? Math.round(row.latencySum / row.up) : null,
          }));
    return { range, buckets, events };
  }

  #uptime(serviceId: string, now: number): Uptime {
    const hours = this.#stores.monitoring.hoursSince(serviceId, startOfHour(now - 30 * DAY));
    const fraction = (length: number) => {
      const since = startOfHour(now - length);
      let [total, up] = [0, 0];
      for (const row of hours) {
        if (row.hour < since) continue;
        total += row.total;
        up += row.up;
      }
      return total > 0 ? up / total : null;
    };
    return { day: fraction(DAY), week: fraction(7 * DAY), month: fraction(30 * DAY) };
  }

  #rawBuckets(serviceId: string, since: number, size: number) {
    const buckets = new Map<number, { total: number; up: number; latencySum: number }>();
    for (const sample of this.#stores.monitoring.resultsSince(serviceId, since)) {
      const at = Math.floor(sample.at / size) * size;
      const bucket = buckets.get(at) ?? { total: 0, up: 0, latencySum: 0 };
      bucket.total += 1;
      if (sample.ok) {
        bucket.up += 1;
        bucket.latencySum += sample.latencyMs ?? 0;
      }
      buckets.set(at, bucket);
    }
    return [...buckets].map(([at, { total, up, latencySum }]) => ({
      at,
      total,
      up,
      latencyMs: up > 0 ? Math.round(latencySum / up) : null,
    }));
  }
}
