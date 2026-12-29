import type { CalendarData, CalendarEvent } from '@atrium/shared';
import clsx from 'clsx';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { formatTime } from '../lib/format.ts';
import { useBootstrap } from '../lib/queries.ts';
import { IconButton } from '../ui/button.tsx';
import { dayKey, eventsByDay, monthDays, startOf, upcomingEvents } from './calendar.ts';
import { CardData } from './card-data.tsx';
import type { WidgetProps } from './registry.ts';

export function CalendarCard({ id, config }: WidgetProps<'calendar'>) {
  return (
    <CardData<CalendarData> widgetId={id} refreshSeconds={900}>
      {({ events }) => <Calendar events={events} showAgenda={config.showAgenda} />}
    </CardData>
  );
}

interface CalendarProps {
  events: CalendarEvent[];
  showAgenda: boolean;
}

function Calendar({ events, showAgenda }: CalendarProps) {
  const { weekStart } = useBootstrap().general;
  const today = new Date();
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState<string>();
  const month = new Date(today.getFullYear(), today.getMonth() + offset, 1);
  const days = monthDays(month.getFullYear(), month.getMonth(), weekStart);
  const byDay = eventsByDay(events);
  const agenda = selected ? (byDay.get(selected) ?? []) : upcomingEvents(events, today, 6);

  const formatDay = new Intl.DateTimeFormat(undefined, { dateStyle: 'full' });
  const formatWeekday = new Intl.DateTimeFormat(undefined, { weekday: 'short' });
  const formatWhen = (event: CalendarEvent) => {
    const start = startOf(event);
    const day = new Intl.DateTimeFormat(undefined, {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    }).format(start);
    if (event.allDay) return selected ? 'All day' : day;
    return selected ? formatTime(start) : `${day}, ${formatTime(start)}`;
  };

  return (
    <div className="flex h-full flex-col">
      <div className="mb-1 flex items-center justify-between">
        <button
          type="button"
          onClick={() => {
            setOffset(0);
            setSelected(undefined);
          }}
          title="Back to today"
          className="rounded-control font-semibold hover:underline"
        >
          {new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' }).format(month)}
        </button>
        <div className="-mr-2 flex">
          <IconButton
            icon={ChevronLeft}
            label="Previous month"
            className="size-8"
            onClick={() => setOffset(offset - 1)}
          />
          <IconButton
            icon={ChevronRight}
            label="Next month"
            className="size-8"
            onClick={() => setOffset(offset + 1)}
          />
        </div>
      </div>
      <div className="grid grid-cols-7 text-center text-sm">
        {days.slice(0, 7).map((day) => (
          <span key={day.getDay()} className="pb-1 text-muted text-xs">
            {formatWeekday.format(day)}
          </span>
        ))}
        {days.map((day) => {
          const key = dayKey(day);
          const count = byDay.get(key)?.length ?? 0;
          const isToday = key === dayKey(today);
          const label = `${formatDay.format(day)}${count > 0 ? `, ${count} events` : ''}`;
          return (
            <button
              key={key}
              type="button"
              aria-label={label}
              aria-current={isToday ? 'date' : undefined}
              aria-pressed={selected === key}
              onClick={() => setSelected(selected === key ? undefined : key)}
              className={clsx(
                'relative mx-auto flex h-7 w-8 items-center justify-center rounded-control tabular-nums',
                isToday ? 'bg-accent font-semibold text-accent-ink' : 'hover:bg-raised',
                !isToday && day.getMonth() !== month.getMonth() && 'text-muted',
                selected === key && 'ring-2 ring-accent-text',
              )}
            >
              {day.getDate()}
              {count > 0 && (
                <span
                  className={clsx(
                    'absolute bottom-0.5 size-1 rounded-full',
                    isToday ? 'bg-accent-ink' : 'bg-accent-text',
                  )}
                />
              )}
            </button>
          );
        })}
      </div>
      {showAgenda && (agenda.length > 0 || selected) && (
        <ul className="mt-2.5 flex flex-col gap-1.5 border-line border-t pt-2.5 text-sm">
          {agenda.length === 0 && <li className="text-muted">Nothing planned on this day.</li>}
          {agenda.map((event) => (
            <li key={`${event.start} ${event.feed} ${event.title}`} className="flex gap-2.5">
              <span className="shrink-0 text-muted tabular-nums">{formatWhen(event)}</span>
              <span className="min-w-0 truncate" title={`${event.title} (${event.feed})`}>
                {event.title}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
