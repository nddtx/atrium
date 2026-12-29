import type { CalendarData, CalendarEvent } from '@atrium/shared';
import ICAL from 'ical.js';
import { outboundRequest } from '../lib/outbound.ts';
import { DAY } from '../lib/time.ts';
import type { WidgetProvider } from './types.ts';

const PAST = 40 * DAY;
const FUTURE = 100 * DAY;
const MAX_EVENTS = 1000;
/** Guards against rules that repeat every second. */
const MAX_OCCURRENCES = 5000;

function formatTime(time: ICAL.Time): string {
  return time.isDate ? time.toString() : time.toJSDate().toISOString();
}

/** Reads the events between two moments, with repeating events expanded. */
export function parseCalendar(
  ics: string,
  feed: string,
  from: number,
  to: number,
): CalendarEvent[] {
  const calendar = new ICAL.Component(ICAL.parse(ics));
  for (const zone of calendar.getAllSubcomponents('vtimezone')) ICAL.TimezoneService.register(zone);

  const components = calendar.getAllSubcomponents('vevent');
  const events: CalendarEvent[] = [];
  const add = (title: string, start: ICAL.Time, end: ICAL.Time) => {
    if (end.toJSDate().getTime() < from || start.toJSDate().getTime() > to) return;
    events.push({
      title: title || 'Untitled',
      feed,
      start: formatTime(start),
      end: formatTime(end),
      allDay: start.isDate,
    });
  };

  for (const component of components) {
    // Changed occurrences are found through the event they belong to.
    if (component.hasProperty('recurrence-id')) continue;
    const uid = component.getFirstPropertyValue('uid');
    const exceptions = components.filter(
      (other) => other.hasProperty('recurrence-id') && other.getFirstPropertyValue('uid') === uid,
    );
    const event = new ICAL.Event(component, { exceptions } as never);
    if (!event.startDate) continue;
    if (!event.isRecurring()) {
      add(event.summary, event.startDate, event.endDate);
      continue;
    }
    const iterator = event.iterator();
    for (let count = 0; count < MAX_OCCURRENCES && events.length < MAX_EVENTS; count += 1) {
      const next = iterator.next();
      if (!next || next.toJSDate().getTime() > to) break;
      const occurrence = event.getOccurrenceDetails(next);
      add(occurrence.item.summary, occurrence.startDate, occurrence.endDate);
    }
  }
  return events;
}

export const calendarProvider: WidgetProvider<'calendar'> = {
  cacheSeconds: () => 900,
  async load(config): Promise<CalendarData> {
    const now = Date.now();
    const feeds = await Promise.all(
      config.feeds.map(async ({ name, url }) => {
        const response = await outboundRequest(url, {
          maxBytes: 10_000_000,
          rejectLargeBody: true,
        });
        if (response.status !== 200)
          throw new Error(`${name} answered with HTTP ${response.status}`);
        try {
          return parseCalendar(response.body.toString('utf8'), name, now - PAST, now + FUTURE);
        } catch {
          throw new Error(`${name} is not a valid iCal feed`);
        }
      }),
    );
    const events = feeds.flat().sort((a, b) => a.start.localeCompare(b.start));
    return { events: events.slice(0, MAX_EVENTS) };
  },
};
