import { describe, expect, it } from 'vitest';
import {
  type AlertAction,
  type AlertState,
  advanceAlert,
  initialAlertState,
} from '../../src/alerts/state-machine.ts';
import { MINUTE } from '../../src/lib/time.ts';

const rule = { failureThreshold: 3, cooldownMinutes: 30, notifyRecovery: true };

/** Feeds results one minute apart. "x" is a failure, "." a success, "m" a failure in maintenance. */
function play(results: string, options: Partial<typeof rule> = {}, start?: AlertState) {
  let state = start ?? initialAlertState;
  const actions: string[] = [];
  [...results].forEach((symbol, index) => {
    const result = { ok: symbol === '.', at: index * MINUTE, maintenance: symbol === 'm' };
    const step = advanceAlert(state, result, { ...rule, ...options });
    state = step.state;
    const letters: Record<AlertAction, string> = { none: '-', down: 'D', recovery: 'R' };
    actions.push(letters[step.action]);
  });
  return { actions: actions.join(''), state };
}

describe('advanceAlert', () => {
  it('alerts once when the threshold is reached', () => {
    expect(play('..xxxxx').actions).toBe('----D--');
  });
  it('does not alert when the service recovers before the threshold', () => {
    expect(play('xx.xx.').actions).toBe('------');
  });
  it('announces the recovery once', () => {
    expect(play('xxx...').actions).toBe('--DR--');
  });
  it('can keep recoveries quiet', () => {
    expect(play('xxx..', { notifyRecovery: false }).actions).toBe('--D--');
  });
  it('holds back a second outage during the cooldown, including its recovery', () => {
    expect(play('xxx.xxx.').actions).toBe('--DR----');
  });
  it('alerts after the cooldown if the second outage lasts', () => {
    expect(play('x.xxxx', { failureThreshold: 1, cooldownMinutes: 4 }).actions).toBe('DR--D-');
  });
  it('alerts for every outage without a cooldown', () => {
    expect(play('x.x.', { failureThreshold: 1, cooldownMinutes: 0 }).actions).toBe('DRDR');
  });
  it('counts nothing during maintenance', () => {
    expect(play('xxmmmm').actions).toBe('------');
    expect(play('xxmmx').actions).toBe('----D');
  });
  it('sends the recovery after maintenance if the outage was announced before it', () => {
    expect(play('xxxmm.').actions).toBe('--D--R');
  });
  it('continues from a saved state, as after a restart', () => {
    const saved = play('xxx').state;
    expect(play('xxx', {}, JSON.parse(JSON.stringify(saved))).actions).toBe('---');
  });
});
