import { type MaintenanceConfig, type MaintenanceSchedule, weekdays } from '@atrium/shared';
import { DAY, localTime, MINUTE, parseTimeOfDay } from '../lib/time.ts';

const MINUTES_PER_WEEK = (7 * DAY) / MINUTE;

/** True if a schedule covers the moment `at`. Weekly times use the wall clock of `timeZone`. */
export function isScheduleActive(
  schedule: MaintenanceSchedule,
  at: number,
  timeZone: string,
): boolean {
  if (schedule.type === 'once') {
    return at >= Date.parse(schedule.start) && at < Date.parse(schedule.end);
  }
  const local = localTime(at, timeZone);
  const now = weekdays.indexOf(local.weekday) * 1440 + local.minutesSinceMidnight;
  return schedule.days.some((day) => {
    const start = weekdays.indexOf(day) * 1440 + parseTimeOfDay(schedule.startTime);
    // The remainder handles windows that run past midnight on Sunday.
    const elapsed = (now - start + MINUTES_PER_WEEK) % MINUTES_PER_WEEK;
    return elapsed < schedule.durationMinutes;
  });
}

export function isInMaintenance(
  windows: Pick<MaintenanceConfig, 'enabled' | 'services' | 'schedule'>[],
  serviceId: string,
  at: number,
  timeZone: string,
): boolean {
  return windows.some(
    (window) =>
      window.enabled &&
      (window.services.length === 0 || window.services.includes(serviceId)) &&
      isScheduleActive(window.schedule, at, timeZone),
  );
}
