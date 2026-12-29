import { createHash } from 'node:crypto';
import { getWidgetDefinition, type WidgetConfig, type WidgetType } from '@atrium/shared';
import type { WidgetRow } from '../db/stores/widgets.ts';
import { errorMessage, HttpError } from '../lib/errors.ts';
import type { SecretConfig } from '../lib/secret-config.ts';
import { SECOND } from '../lib/time.ts';
import { calendarProvider } from './calendar.ts';
import { customApiProvider } from './custom-api.ts';
import { rssProvider } from './rss.ts';
import { createSystemProvider } from './system.ts';
import type { WidgetProvider } from './types.ts';
import { weatherProvider } from './weather.ts';

const ERROR_CACHE = 30 * SECOND;

interface CacheEntry {
  expiresAt: number;
  data: Promise<unknown>;
}

/** Loads card data through the provider of the widget type and caches it for all visitors. */
export class WidgetData {
  readonly #secrets: SecretConfig;
  readonly #cache = new Map<string, CacheEntry>();
  /** Add a provider here for each widget definition that has `hasData`. */
  readonly #providers: { [T in WidgetType]?: WidgetProvider<T> };

  constructor(secrets: SecretConfig, dataDir: string) {
    this.#secrets = secrets;
    this.#providers = {
      system: createSystemProvider(dataDir),
      weather: weatherProvider,
      rss: rssProvider,
      calendar: calendarProvider,
      'custom-api': customApiProvider,
    };
  }

  async load(widget: WidgetRow, now = Date.now()): Promise<unknown> {
    const type = widget.type as WidgetType;
    const provider = this.#providers[type] as WidgetProvider<WidgetType> | undefined;
    const definition = getWidgetDefinition(type);
    if (!provider || !definition) throw new HttpError(404, 'This card has no data');

    const parsed = definition.config.safeParse(this.#secrets.open(widget));
    if (!parsed.success) throw new HttpError(422, 'Check the settings of this card');
    const config = parsed.data as WidgetConfig<WidgetType>;

    // Hashed, because the config can contain secrets. Two cards with equal settings share a result.
    const key = createHash('sha256')
      .update(JSON.stringify([type, config]))
      .digest('hex');
    let entry = this.#cache.get(key);
    if (!entry || entry.expiresAt <= now) {
      const fresh: CacheEntry = {
        expiresAt: now + provider.cacheSeconds(config) * SECOND,
        data: provider.load(config),
      };
      fresh.data.catch(() => {
        fresh.expiresAt = Math.min(fresh.expiresAt, now + ERROR_CACHE);
      });
      this.#removeExpired(now);
      this.#cache.set(key, fresh);
      entry = fresh;
    }
    try {
      return await entry.data;
    } catch (error) {
      throw new HttpError(502, errorMessage(error));
    }
  }

  #removeExpired(now: number): void {
    for (const [key, entry] of this.#cache) if (entry.expiresAt <= now) this.#cache.delete(key);
  }
}
