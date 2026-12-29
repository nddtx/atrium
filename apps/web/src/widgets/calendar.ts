/** Date helpers for the calendar card. All days are in the visitor's time zone. */
import type { CalendarEvent, Settings } from '@atrium/shared';

/** YYYY-MM-DD in local time. */
export function dayKey(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

/** Six weeks that contain the month, so the card keeps its height. */
export function monthDays(
  year: number,
  month: number,
  weekStart: Settings['general']['weekStart'],
): Date[] {
  const first = new Date(year, month, 1);
  const offset = (first.getDay() - (weekStart === 'monday' ? 1 : 0) + 7) % 7;
  return Array.from({ length: 42 }, (_, index) => addDays(first, index - offset));
}

/** All-day events have plain dates, which belong to that day in every time zone. */
export function startOf(event: CalendarEvent): Date {
  return new Date(event.allDay ? `${event.start}T00:00` : event.start);
}

function endOf(event: CalendarEvent): Date {
  return new Date(event.allDay ? `${event.end}T00:00` : event.end);
}

/** Groups events by every day they touch. */
export function eventsByDay(events: readonly CalendarEvent[]): Map<string, CalendarEvent[]> {
  const days = new Map<string, CalendarEvent[]>();
  for (const event of events) {
    const start = startOf(event);
    // The end is exclusive. An event without a length still belongs to the day it starts.
    const last = new Date(Math.max(start.getTime(), endOf(event).getTime() - 1));
    for (let day = addDays(start, 0); day <= last; day = addDays(day, 1)) {
      const key = dayKey(day);
      days.set(key, [...(days.get(key) ?? []), event]);
    }
  }
  return days;
}

/** Events that have not ended yet, soonest first. */
export function upcomingEvents(
  events: readonly CalendarEvent[],
  now: Date,
  limit: number,
): CalendarEvent[] {
  return events
    .filter((event) => endOf(event) > now)
    .sort((a, b) => startOf(a).getTime() - startOf(b).getTime())
    .slice(0, limit);
}
