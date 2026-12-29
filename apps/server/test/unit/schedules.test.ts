import type { MaintenanceSchedule } from '@atrium/shared';
import { describe, expect, it } from 'vitest';
import { isInMaintenance, isScheduleActive } from '../../src/alerts/maintenance.ts';
import { isBackupDue } from '../../src/backup/schedule.ts';

const at = (iso: string) => Date.parse(iso);

describe('maintenance windows', () => {
  const nightly: MaintenanceSchedule = {
    type: 'weekly',
    days: ['sun'],
    startTime: '23:00',
    durationMinutes: 120,
  };

  it('uses the local time of the zone', () => {
    // 2026-07-05 is a Sunday. Amsterdam is two hours ahead of UTC in summer.
    expect(isScheduleActive(nightly, at('2026-07-05T20:59:00Z'), 'Europe/Amsterdam')).toBe(false);
    expect(isScheduleActive(nightly, at('2026-07-05T21:00:00Z'), 'Europe/Amsterdam')).toBe(true);
  });
  it('continues past midnight into the next week', () => {
    expect(isScheduleActive(nightly, at('2026-07-05T22:59:00Z'), 'Europe/Amsterdam')).toBe(true);
    expect(isScheduleActive(nightly, at('2026-07-05T23:00:00Z'), 'Europe/Amsterdam')).toBe(false);
  });
  it('supports a single period', () => {
    const once: MaintenanceSchedule = {
      type: 'once',
      start: '2026-07-01T10:00:00+02:00',
      end: '2026-07-01T11:00:00+02:00',
    };
    expect(isScheduleActive(once, at('2026-07-01T08:30:00Z'), '')).toBe(true);
    expect(isScheduleActive(once, at('2026-07-01T09:00:00Z'), '')).toBe(false);
  });
  it('only covers the listed services, or all of them', () => {
    const window = { enabled: true, services: ['a'], schedule: nightly };
    const now = at('2026-07-05T21:30:00Z');
    expect(isInMaintenance([window], 'a', now, 'Europe/Amsterdam')).toBe(true);
    expect(isInMaintenance([window], 'b', now, 'Europe/Amsterdam')).toBe(false);
    expect(isInMaintenance([{ ...window, services: [] }], 'b', now, 'Europe/Amsterdam')).toBe(true);
    expect(isInMaintenance([{ ...window, enabled: false }], 'a', now, 'Europe/Amsterdam')).toBe(
      false,
    );
  });
});

describe('isBackupDue', () => {
  const daily = { enabled: true, frequency: 'daily', time: '03:30', keep: 7 } as const;
  const morning = at('2026-07-05T04:00:00Z');

  it('waits for the time of day', () => {
    expect(isBackupDue(daily, 'UTC', '2026-07-04', at('2026-07-05T03:29:00Z'))).toBe(false);
    expect(isBackupDue(daily, 'UTC', '2026-07-04', at('2026-07-05T03:30:00Z'))).toBe(true);
  });
  it('runs once a day', () => {
    expect(isBackupDue(daily, 'UTC', '2026-07-05', morning)).toBe(false);
  });
  it('runs once a week', () => {
    const weekly = { ...daily, frequency: 'weekly' } as const;
    expect(isBackupDue(weekly, 'UTC', '2026-06-29', morning)).toBe(false);
    expect(isBackupDue(weekly, 'UTC', '2026-06-28', morning)).toBe(true);
  });
  it('does nothing when it is turned off', () => {
    expect(isBackupDue({ ...daily, enabled: false }, 'UTC', undefined, morning)).toBe(false);
  });
});
