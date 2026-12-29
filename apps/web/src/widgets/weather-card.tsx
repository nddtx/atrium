import type { WeatherCondition, WeatherData } from '@atrium/shared';
import {
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudMoon,
  CloudRain,
  CloudSnow,
  CloudSun,
  type LucideIcon,
  Moon,
  Sun,
} from 'lucide-react';
import { CardData } from './card-data.tsx';
import type { WidgetProps } from './registry.ts';

const conditions: Record<WeatherCondition, { label: string; icon: LucideIcon }> = {
  clear: { label: 'Clear', icon: Sun },
  'partly-cloudy': { label: 'Partly cloudy', icon: CloudSun },
  cloudy: { label: 'Cloudy', icon: Cloud },
  fog: { label: 'Fog', icon: CloudFog },
  drizzle: { label: 'Drizzle', icon: CloudDrizzle },
  rain: { label: 'Rain', icon: CloudRain },
  snow: { label: 'Snow', icon: CloudSnow },
  thunderstorm: { label: 'Thunderstorm', icon: CloudLightning },
};

function iconFor(condition: WeatherCondition, isDay: boolean): LucideIcon {
  if (!isDay && condition === 'clear') return Moon;
  if (!isDay && condition === 'partly-cloudy') return CloudMoon;
  return conditions[condition].icon;
}

/** Dates arrive as YYYY-MM-DD, which Date would read as midnight UTC. Noon is always the same day. */
const weekday = (date: string) =>
  new Intl.DateTimeFormat(undefined, { weekday: 'short' }).format(new Date(`${date}T12:00`));

function Weather({ data }: { data: WeatherData }) {
  const { current, days, units } = data;
  const Icon = iconFor(current.condition, current.isDay);
  return (
    <div className="flex h-full flex-col justify-between gap-3">
      <div>
        <div className="flex items-center gap-3">
          <Icon size={40} strokeWidth={1.5} className="shrink-0 text-accent-text" aria-hidden />
          <span className="font-semibold text-4xl tabular-nums leading-none tracking-tight">
            {Math.round(current.temperature)}°
          </span>
          <div className="min-w-0 text-sm leading-snug">
            <p className="truncate font-medium">{data.place}</p>
            <p className="truncate text-muted">{conditions[current.condition].label}</p>
          </div>
        </div>
        <p className="mt-2.5 text-muted text-sm tabular-nums">
          Feels like {Math.round(current.feelsLike)}°, humidity {Math.round(current.humidity)}%,
          wind {Math.round(current.wind)} {units === 'metric' ? 'km/h' : 'mph'}
        </p>
      </div>
      {days.length > 0 && (
        <ul className="grid auto-cols-fr grid-flow-col border-line border-t pt-2.5 text-center text-sm">
          {days.map((day) => {
            const { icon: DayIcon, label } = conditions[day.condition];
            return (
              <li key={day.date} className="flex flex-col items-center gap-1">
                <span className="text-muted">{weekday(day.date)}</span>
                <DayIcon size={20} strokeWidth={1.75} aria-label={label} />
                <span className="tabular-nums leading-tight">
                  <span className="font-medium">{Math.round(day.max)}°</span>
                  <span className="block text-muted">{Math.round(day.min)}°</span>
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export function WeatherCard({ id }: WidgetProps<'weather'>) {
  return (
    <CardData<WeatherData> widgetId={id} refreshSeconds={900}>
      {(data) => <Weather data={data} />}
    </CardData>
  );
}
