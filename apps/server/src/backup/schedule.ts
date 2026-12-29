import type { Settings } from '@atrium/shared';
import { localTime, parseTimeOfDay } from '../lib/time.ts';

/**
 * Decides if a scheduled backup is due. `lastDate` is the local date of the last scheduled backup.
 * A backup that was missed, because the server was off, is made as soon as possible.
 */
export function isBackupDue(
  settings: Settings['backup'],
  timeZone: string,
  lastDate: string | undefined,
  now: number,
): boolean {
  if (!settings.enabled) return false;
  const local = localTime(now, timeZone);
  if (local.minutesSinceMidnight < parseTimeOfDay(settings.time)) return false;
  if (lastDate === undefined) return true;
  const days = (Date.parse(local.date) - Date.parse(lastDate)) / 86_400_000;
  return days >= (settings.frequency === 'weekly' ? 7 : 1);
}
