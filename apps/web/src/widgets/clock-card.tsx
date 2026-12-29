import { useEffect, useState } from 'react';
import { useBootstrap } from '../lib/queries.ts';
import type { WidgetProps } from './registry.ts';

/** The current time, updated exactly when the shown second or minute changes. */
function useNow(step: number): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      setNow(Date.now());
      timer = setTimeout(tick, step - (Date.now() % step));
    };
    tick();
    return () => clearTimeout(timer);
  }, [step]);
  return now;
}

export function ClockCard({ config }: WidgetProps<'clock'>) {
  const { general } = useBootstrap();
  const now = useNow(config.showSeconds ? 1000 : 60_000);
  const zone = config.timeZone ? { timeZone: config.timeZone } : {};
  const time = new Intl.DateTimeFormat(undefined, {
    ...zone,
    hour: general.hourCycle === '24h' ? '2-digit' : 'numeric',
    minute: '2-digit',
    ...(config.showSeconds && { second: '2-digit' }),
    hourCycle: general.hourCycle === '24h' ? 'h23' : 'h12',
  }).format(now);
  const date = new Intl.DateTimeFormat(undefined, {
    ...zone,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(now);
  const city = config.timeZone.split('/').at(-1)?.replaceAll('_', ' ');

  return (
    <div className="@container flex h-full flex-col justify-center">
      <time
        dateTime={new Date(now).toISOString()}
        className="font-semibold text-[clamp(1.5rem,16cqw,2.75rem)] tabular-nums leading-none tracking-tight"
      >
        {time}
      </time>
      {(config.showDate || city) && (
        <p className="mt-1 truncate text-muted text-sm">
          {[city, config.showDate && date].filter(Boolean).join(', ')}
        </p>
      )}
    </div>
  );
}
