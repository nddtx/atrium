/** What the server sends for cards that load data. */

export interface CustomApiData {
  rows: { label: string; value: string }[];
}

export interface SystemData {
  /** Usage is a fraction between 0 and 1. */
  cpu?: { usage: number; cores: number };
  /** Bytes. */
  memory?: { used: number; total: number };
  disk?: { used: number; total: number };
  uptimeSeconds?: number;
}

export interface FeedEntry {
  title: string;
  link: string;
  /** Unix milliseconds. */
  publishedAt: number | null;
}

export interface FeedData {
  title: string;
  entries: FeedEntry[];
}

export interface CalendarEvent {
  title: string;
  feed: string;
  /** YYYY-MM-DD for all-day events, otherwise ISO 8601. The end of an all-day event is exclusive. */
  start: string;
  end: string;
  allDay: boolean;
}

export interface CalendarData {
  events: CalendarEvent[];
}

export type WeatherCondition =
  'clear' | 'partly-cloudy' | 'cloudy' | 'fog' | 'drizzle' | 'rain' | 'snow' | 'thunderstorm';

export interface WeatherData {
  place: string;
  units: 'metric' | 'imperial';
  current: {
    temperature: number;
    feelsLike: number;
    /** Percent. */
    humidity: number;
    wind: number;
    condition: WeatherCondition;
    isDay: boolean;
  };
  days: { date: string; min: number; max: number; condition: WeatherCondition }[];
}
