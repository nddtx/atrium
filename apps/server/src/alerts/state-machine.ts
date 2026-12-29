import type { AlertRuleConfig } from '@atrium/shared';
import { MINUTE } from '../lib/time.ts';

/** What the server remembers about one rule and one service. */
export interface AlertState {
  /** Failed checks in a row. */
  failures: number;
  /** True while an outage alert has been sent and the service has not recovered. */
  notified: boolean;
  lastAlertAt: number | null;
}

export const initialAlertState: AlertState = { failures: 0, notified: false, lastAlertAt: null };

export type AlertAction = 'none' | 'down' | 'recovery';

/**
 * Decides what one check result means for one alert rule. Pure, so every case is easy to test.
 *
 * - An outage alert is sent once per outage, when the failures reach the threshold.
 * - Within the cooldown after an alert, a new outage waits. If it lasts longer, the alert follows.
 * - A recovery is only announced if the outage was.
 * - Maintenance freezes the state: nothing is counted or sent until the window ends.
 */
export function advanceAlert(
  state: AlertState,
  result: { ok: boolean; at: number; maintenance: boolean },
  rule: Pick<AlertRuleConfig, 'failureThreshold' | 'cooldownMinutes' | 'notifyRecovery'>,
): { state: AlertState; action: AlertAction } {
  if (result.maintenance) return { state, action: 'none' };

  if (result.ok) {
    return {
      state: { ...state, failures: 0, notified: false },
      action: state.notified && rule.notifyRecovery ? 'recovery' : 'none',
    };
  }

  const failures = state.failures + 1;
  const coolingDown =
    state.lastAlertAt !== null && result.at - state.lastAlertAt < rule.cooldownMinutes * MINUTE;
  if (state.notified || failures < rule.failureThreshold || coolingDown) {
    return { state: { ...state, failures }, action: 'none' };
  }
  return { state: { failures, notified: true, lastAlertAt: result.at }, action: 'down' };
}
