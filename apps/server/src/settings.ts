import {
  defaultSettings,
  type Settings,
  type SettingsPatch,
  type SettingsSection,
  type Source,
  settingsSchemas,
} from '@atrium/shared';
import type { Stores } from './db/stores/index.ts';
import { HttpError } from './lib/errors.ts';

const sections = Object.keys(settingsSchemas) as SettingsSection[];

/** Lists the leaf values of a patch with dotted keys, for example "general.siteTitle". */
export function flattenSettings(patch: SettingsPatch): [key: string, value: unknown][] {
  return sections.flatMap((section) =>
    Object.entries(patch[section] ?? {})
      .filter(([, value]) => value !== undefined)
      .map(([key, value]): [string, unknown] => [`${section}.${key}`, value]),
  );
}

/** Reads and writes settings. The order of precedence is: config.yaml, then the UI, then defaults. */
export class SettingsService {
  readonly #stores: Stores;
  #cache: { values: Settings; managedKeys: string[] } | undefined;

  constructor(stores: Stores) {
    this.#stores = stores;
  }

  get values(): Settings {
    return this.#load().values;
  }

  /** Keys that config.yaml sets. */
  get managedKeys(): string[] {
    return this.#load().managedKeys;
  }

  /** Changes made in the UI. */
  update(patch: SettingsPatch): void {
    const entries = flattenSettings(patch);
    const managed = entries.find(([key]) => this.managedKeys.includes(key));
    if (managed) throw new HttpError(409, `${managed[0]} is set in config.yaml`);
    this.#stores.transaction(() => {
      for (const [key, value] of entries) this.#stores.settings.set(key, value, 'ui');
    });
    this.invalidate();
  }

  /** Replaces all values from one source, for example when config.yaml changed. */
  replaceSource(patch: SettingsPatch, source: Source): void {
    this.#stores.settings.removeSource(source);
    for (const [key, value] of flattenSettings(patch))
      this.#stores.settings.set(key, value, source);
    this.invalidate();
  }

  /** Forgets cached values. Call this after changing settings directly in the database. */
  invalidate(): void {
    this.#cache = undefined;
  }

  #load() {
    if (this.#cache) return this.#cache;
    const rows = this.#stores.settings.list();
    const stored = new Map<string, unknown>();
    for (const source of ['ui', 'file'] as const) {
      for (const row of rows) if (row.source === source) stored.set(row.key, row.value);
    }
    const values = structuredClone(defaultSettings) as unknown as Record<
      string,
      Record<string, unknown>
    >;
    for (const section of sections) {
      for (const [key, schema] of Object.entries(settingsSchemas[section].shape)) {
        // Values that no longer fit the schema, for example after an update, fall back to the default.
        const parsed = schema.safeParse(stored.get(`${section}.${key}`));
        if (parsed.success) (values[section] as Record<string, unknown>)[key] = parsed.data;
      }
    }
    this.#cache = {
      values: values as unknown as Settings,
      managedKeys: rows.filter((row) => row.source === 'file').map((row) => row.key),
    };
    return this.#cache;
  }
}
