import type { WeatherCondition, WeatherData, WidgetConfig } from '@atrium/shared';
import { fetchJson } from './fetch-json.ts';
import type { WidgetProvider } from './types.ts';

type Config = WidgetConfig<'weather'>;
interface Place {
  name: string;
  latitude: number;
  longitude: number;
}

/**
 * A source of weather data. To add one: implement this, register it in `sources` below, and add
 * its id to the `provider` options in packages/shared/src/widgets/information.ts.
 */
interface WeatherSource {
  findPlace(name: string, config: Config): Promise<Place | null>;
  load(place: Place, config: Config): Promise<Omit<WeatherData, 'place' | 'units'>>;
}

function query(base: string, parameters: Record<string, string | number>): string {
  const url = new URL(base);
  for (const [key, value] of Object.entries(parameters)) url.searchParams.set(key, String(value));
  return url.href;
}

/** Maps WMO weather codes, see https://open-meteo.com/en/docs. */
export function conditionFromWmo(code: number): WeatherCondition {
  if (code === 0) return 'clear';
  if (code <= 2) return 'partly-cloudy';
  if (code === 3) return 'cloudy';
  if (code <= 48) return 'fog';
  if (code <= 57) return 'drizzle';
  if (code <= 67 || (code >= 80 && code <= 82)) return 'rain';
  if (code <= 77 || code === 85 || code === 86) return 'snow';
  return 'thunderstorm';
}

const openMeteo: WeatherSource = {
  async findPlace(name) {
    const answer = (await fetchJson(
      query('https://geocoding-api.open-meteo.com/v1/search', { name, count: 1 }),
    )) as { results?: Place[] };
    return answer.results?.[0] ?? null;
  },
  async load(place, config) {
    const imperial = config.units === 'imperial';
    const answer = (await fetchJson(
      query('https://api.open-meteo.com/v1/forecast', {
        latitude: place.latitude,
        longitude: place.longitude,
        current:
          'temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code,is_day',
        daily: 'temperature_2m_min,temperature_2m_max,weather_code',
        timezone: 'auto',
        forecast_days: 6,
        temperature_unit: imperial ? 'fahrenheit' : 'celsius',
        wind_speed_unit: imperial ? 'mph' : 'kmh',
      }),
    )) as {
      current: Record<string, number>;
      daily: Record<'temperature_2m_min' | 'temperature_2m_max' | 'weather_code', number[]> & {
        time: string[];
      };
    };
    const { current, daily } = answer;
    return {
      current: {
        temperature: current.temperature_2m ?? 0,
        feelsLike: current.apparent_temperature ?? 0,
        humidity: current.relative_humidity_2m ?? 0,
        wind: current.wind_speed_10m ?? 0,
        condition: conditionFromWmo(current.weather_code ?? 0),
        isDay: current.is_day === 1,
      },
      days: daily.time.slice(1).map((date, index) => ({
        date,
        min: daily.temperature_2m_min[index + 1] ?? 0,
        max: daily.temperature_2m_max[index + 1] ?? 0,
        condition: conditionFromWmo(daily.weather_code[index + 1] ?? 0),
      })),
    };
  },
};

/** Maps OpenWeatherMap condition ids, see https://openweathermap.org/weather-conditions. */
export function conditionFromOpenWeatherMap(id: number): WeatherCondition {
  if (id < 300) return 'thunderstorm';
  if (id < 500) return 'drizzle';
  if (id < 600) return 'rain';
  if (id < 700) return 'snow';
  if (id < 800) return 'fog';
  if (id === 800) return 'clear';
  return id <= 802 ? 'partly-cloudy' : 'cloudy';
}

interface OwmReading {
  dt: number;
  main: { temp: number; feels_like: number; humidity: number; temp_min: number; temp_max: number };
  weather: { id: number; icon: string }[];
  wind: { speed: number };
}

const openWeatherMap: WeatherSource = {
  async findPlace(name, config) {
    const [first] = (await fetchJson(
      query('https://api.openweathermap.org/geo/1.0/direct', {
        q: name,
        limit: 1,
        appid: config.apiKey,
      }),
    )) as { name: string; lat: number; lon: number }[];
    return first ? { name: first.name, latitude: first.lat, longitude: first.lon } : null;
  },
  async load(place, config) {
    const parameters = {
      lat: place.latitude,
      lon: place.longitude,
      units: config.units,
      appid: config.apiKey,
    };
    const base = 'https://api.openweathermap.org/data/2.5';
    const [now, forecast] = (await Promise.all([
      fetchJson(query(`${base}/weather`, parameters)),
      fetchJson(query(`${base}/forecast`, parameters)),
    ])) as [OwmReading, { list: OwmReading[]; city: { timezone: number } }];

    // The free forecast has one entry per three hours, so combine them into local days.
    const localDate = (seconds: number) =>
      new Date((seconds + forecast.city.timezone) * 1000).toISOString().slice(0, 10);
    const byDay = Map.groupBy(forecast.list, (entry) => localDate(entry.dt));
    byDay.delete(localDate(now.dt));

    return {
      current: {
        temperature: now.main.temp,
        feelsLike: now.main.feels_like,
        humidity: now.main.humidity,
        // Metric wind speeds are in m/s.
        wind: config.units === 'metric' ? now.wind.speed * 3.6 : now.wind.speed,
        condition: conditionFromOpenWeatherMap(now.weather[0]?.id ?? 800),
        isDay: now.weather[0]?.icon.endsWith('d') ?? true,
      },
      days: [...byDay].map(([date, entries]) => ({
        date,
        min: Math.min(...entries.map((entry) => entry.main.temp_min)),
        max: Math.max(...entries.map((entry) => entry.main.temp_max)),
        condition: conditionFromOpenWeatherMap(
          entries[Math.floor(entries.length / 2)]?.weather[0]?.id ?? 800,
        ),
      })),
    };
  },
};

const sources: Record<Config['provider'], WeatherSource> = {
  'open-meteo': openMeteo,
  openweathermap: openWeatherMap,
};

export const weatherProvider: WidgetProvider<'weather'> = {
  cacheSeconds: () => 900,
  async load(config): Promise<WeatherData> {
    if (config.provider === 'openweathermap' && !config.apiKey) {
      throw new Error('OpenWeatherMap needs an API key');
    }
    const source = sources[config.provider];
    const { location, latitude, longitude } = config;
    let place: Place | null;
    if (latitude !== null && longitude !== null) place = { name: location, latitude, longitude };
    else if (location) place = await source.findPlace(location, config);
    else throw new Error('Set a place in the card settings');
    if (!place) throw new Error(`Could not find a place called "${location}"`);

    const { current, days } = await source.load(place, config);
    return {
      place: place.name,
      units: config.units,
      current,
      days: days.slice(0, config.days),
    };
  },
};
