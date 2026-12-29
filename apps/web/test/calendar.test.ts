import type { CalendarEvent } from '@atrium/shared';
import { describe, expect, it } from 'vitest';
import { dayKey, eventsByDay, monthDays, upcomingEvents } from '../src/widgets/calendar.ts';

const event = (title: string, start: string, end: string, allDay = false): CalendarEvent => ({
  title,
  start,
  end,
  allDay,
  feed: 'Home',
});

describe('monthDays', () => {
  it('starts on the chosen day of the week', () => {
    // 1 July 2026 is a Wednesday.
    expect(dayKey(monthDays(2026, 6, 'monday')[0] as Date)).toBe('2026-06-29');
    expect(dayKey(monthDays(2026, 6, 'sunday')[0] as Date)).toBe('2026-06-28');
    // 1 February 2026 is a Sunday.
    expect(dayKey(monthDays(2026, 1, 'monday')[0] as Date)).toBe('2026-01-26');
    expect(dayKey(monthDays(2026, 1, 'sunday')[0] as Date)).toBe('2026-02-01');
  });

  it('has 42 different days, also when the clock changes', () => {
    for (let month = 0; month < 12; month += 1) {
      expect(new Set(monthDays(2026, month, 'monday').map(dayKey)).size).toBe(42);
    }
  });
});

describe('eventsByDay', () => {
  it('does not count the exclusive end of an all-day event', () => {
    const days = eventsByDay([event('Holiday', '2026-07-01', '2026-07-03', true)]);
    expect([...days.keys()]).toEqual(['2026-07-01', '2026-07-02']);
  });

  it('keeps an event without a length', () => {
    const days = eventsByDay([event('Reminder', '2026-07-01T10:00', '2026-07-01T10:00')]);
    expect([...days.keys()]).toEqual(['2026-07-01']);
  });
});

describe('upcomingEvents', () => {
  it('includes running events and leaves out past ones', () => {
    const events = [
      event('Later', '2026-07-01T18:00', '2026-07-01T19:00'),
      event('Over', '2026-07-01T08:00', '2026-07-01T09:00'),
      event('Now', '2026-07-01T11:00', '2026-07-01T13:00'),
      event('Today', '2026-07-01', '2026-07-02', true),
    ];
    const titles = upcomingEvents(events, new Date('2026-07-01T12:00'), 5).map(
      ({ title }) => title,
    );
    expect(titles).toEqual(['Today', 'Now', 'Later']);
  });
});
