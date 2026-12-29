import type { Stores } from '../db/stores/index.ts';
import { formatDuration } from '../lib/time.ts';
import type { NotificationMessage } from '../notifications/types.ts';
import { advanceAlert, initialAlertState } from './state-machine.ts';

export interface AlertInput {
  service: { id: string; name: string; url: string; group: string };
  ok: boolean;
  at: number;
  maintenance: boolean;
  /** What the check reported. */
  detail: string;
  /** When the current outage began, or null if the service was not down. */
  downSince: number | null;
}

function composeMessage(event: 'down' | 'recovery', input: AlertInput): NotificationMessage {
  const { service, detail, at, downSince } = input;
  const outage = downSince === null ? '' : ` It was down for ${formatDuration(at - downSince)}.`;
  return {
    event,
    title: event === 'down' ? `${service.name} is down` : `${service.name} is back up`,
    message:
      event === 'down'
        ? `The check failed: ${detail}`
        : `The check succeeded again: ${detail}.${outage}`,
    time: new Date(at).toISOString(),
    service: { id: service.id, name: service.name, url: service.url, group: service.group },
  };
}

/**
 * Applies one check result to every matching alert rule.
 *
 * Call this inside the transaction that stores the result. The new alert state and the queued
 * notifications are then saved together, so a crash can neither lose nor repeat an alert.
 */
export function evaluateAlerts(stores: Stores, input: AlertInput): void {
  for (const rule of stores.alertRules.list()) {
    const applies = rule.services.length === 0 || rule.services.includes(input.service.id);
    if (!rule.enabled || !applies) continue;

    const previous = stores.alertState.get(rule.id, input.service.id) ?? initialAlertState;
    const { state, action } = advanceAlert(previous, input, rule);
    if (state !== previous) {
      stores.alertState.save({ ...state, ruleId: rule.id, serviceId: input.service.id });
    }
    if (action === 'none') continue;

    const message = composeMessage(action, input);
    for (const channelId of rule.channels) {
      const channel = stores.channels.get(channelId);
      if (!channel?.enabled) continue;
      stores.notifications.add({
        createdAt: input.at,
        nextAttemptAt: input.at,
        channelId,
        channelName: channel.name,
        event: action,
        title: message.title,
        payload: { ...message },
      });
    }
  }
}
