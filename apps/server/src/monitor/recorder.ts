import { evaluateAlerts } from '../alerts/evaluator.ts';
import type { CheckOutcome } from '../checks/types.ts';
import type { Stores } from '../db/stores/index.ts';
import { startOfHour } from './status.ts';

/**
 * Stores one check result: the raw result, the hourly totals, the current state, the up/down
 * history and the alert state. All of it happens in one transaction.
 *
 * During maintenance the state does not change and failures do not count against the uptime.
 */
export function recordOutcome(
  stores: Stores,
  serviceId: string,
  outcome: CheckOutcome,
  options: { at: number; maintenance: boolean },
): void {
  const { at, maintenance } = options;
  stores.transaction(() => {
    const service = stores.services.get(serviceId);
    if (!service) return; // Deleted while the check was running.

    const { ok, latencyMs, message } = outcome;
    const previous = stores.monitoring.getState(serviceId);
    const observed = ok ? 'up' : 'down';
    const state = maintenance ? (previous?.state ?? 'up') : observed;
    const changed = previous?.state !== state;

    stores.monitoring.addResult(serviceId, { at, ok, latencyMs });
    if (ok || !maintenance) {
      stores.monitoring.addToHour(serviceId, startOfHour(at), ok, latencyMs ?? 0);
    }
    if (changed && (previous || state === 'down')) {
      stores.monitoring.addEvent(serviceId, at, state, message);
    }
    stores.monitoring.saveState({
      serviceId,
      state,
      since: changed ? at : (previous?.since ?? at),
      lastCheckAt: at,
      latencyMs,
      message,
    });
    evaluateAlerts(stores, {
      service,
      ok,
      at,
      maintenance,
      detail: message,
      downSince: previous?.state === 'down' ? previous.since : null,
    });
  });
}
