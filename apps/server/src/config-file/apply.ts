import { randomUUID } from 'node:crypto';
import {
  type ConfigDocument,
  getChannelDefinition,
  getWidgetDefinition,
  type ImportSummary,
  type SettingsPatch,
  type Source,
  uniqueId,
} from '@atrium/shared';
import type { Stores } from '../db/stores/index.ts';
import type { SecretConfig, StoredConfig } from '../lib/secret-config.ts';
import { flattenSettings, type SettingsService } from '../settings.ts';

export interface ApplyOptions {
  /** Who owns the result: `file` for config.yaml, `ui` for an import. */
  source: Source;
  /** Imports only: also remove UI items that the document does not contain. */
  replace?: boolean;
  /** Report what would happen without changing anything. */
  dryRun?: boolean;
}

interface Item {
  id: string;
}
interface StoredItem extends Item {
  source: Source;
  position: number;
}
interface SyncStore<Row extends StoredItem> {
  list(): Row[];
  insert(row: Omit<Row, 'position' | 'source'> & { source: Source }): void;
  update(id: string, patch: Partial<Row>): void;
  remove(id: string): void;
  reorder(ids: string[]): void;
}

type Counts = ImportSummary['counts'][string];

/** Thrown to undo the transaction of a dry run. */
class DryRun extends Error {}

const sameJson = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Writes a configuration document to the database, in one transaction.
 *
 * - From config.yaml, the items in the file become read-only and items that left the file are removed.
 * - From an import, items are added or updated. Items that config.yaml owns are never touched.
 */
export class ConfigApplier {
  readonly #stores: Stores;
  readonly #settings: SettingsService;
  readonly #secrets: SecretConfig;

  constructor(stores: Stores, settings: SettingsService, secrets: SecretConfig) {
    this.#stores = stores;
    this.#settings = settings;
    this.#secrets = secrets;
  }

  apply(document: ConfigDocument, options: ApplyOptions): ImportSummary {
    const warnings: string[] = [];
    const counts: ImportSummary['counts'] = {};
    try {
      this.#stores.transaction(() => {
        const admins = this.#stores.users.countActiveAdmins();
        counts.settings = this.#applySettings(document, options, warnings);
        counts.services = this.#sync(this.#stores.services, document.services, options, warnings);
        counts.bookmarks = this.#sync(
          this.#stores.bookmarkGroups,
          document.bookmarks,
          options,
          warnings,
        );
        counts.pages = this.#applyPages(document, options, warnings);
        counts.channels = this.#applyChannels(document, options, warnings);
        counts.alertRules = this.#sync(
          this.#stores.alertRules,
          document.alertRules,
          options,
          warnings,
        );
        counts.maintenance = this.#sync(
          this.#stores.maintenance,
          document.maintenance,
          options,
          warnings,
        );
        counts.users = this.#applyUsers(document, options, warnings);
        if (admins > 0 && this.#stores.users.countActiveAdmins() === 0) {
          throw new Error('This configuration would leave no admin who can sign in');
        }
        this.#checkReferences(document, warnings);
        if (options.dryRun) throw new DryRun();
      });
    } catch (error) {
      if (!(error instanceof DryRun)) throw error;
    } finally {
      this.#settings.invalidate();
    }
    return { applied: !options.dryRun, counts, warnings };
  }

  #applySettings(document: ConfigDocument, options: ApplyOptions, warnings: string[]): Counts {
    const before = new Map(flattenSettings(this.#settings.values));
    const count = (settings: SettingsPatch): Counts => {
      const changed = flattenSettings(settings).filter(
        ([key, value]) => !sameJson(value, before.get(key)),
      );
      return { created: 0, updated: changed.length, removed: 0 };
    };
    if (options.source === 'file') {
      this.#settings.replaceSource(document.settings, 'file');
      return count(document.settings);
    }
    // Settings from the file stay in charge, so leave them out of the import.
    const managed = new Set(this.#settings.managedKeys);
    const editable = Object.fromEntries(
      Object.entries(document.settings).map(([section, values]) => [
        section,
        Object.fromEntries(
          Object.entries(values ?? {}).filter(([key]) => !managed.has(`${section}.${key}`)),
        ),
      ]),
    );
    if (managed.size > 0) warnings.push('Settings from config.yaml were not changed.');
    this.#settings.update(editable);
    return count(editable);
  }

  /** Makes the rows of one table match `entries`. */
  #sync<Row extends StoredItem, Entry extends Item>(
    store: SyncStore<Row>,
    entries: Entry[],
    options: ApplyOptions,
    warnings: string[],
  ): Counts {
    const counts: Counts = { created: 0, updated: 0, removed: 0 };
    const existing = new Map(store.list().map((row) => [row.id, row]));
    const wanted = new Set(entries.map((entry) => entry.id));

    for (const entry of entries) {
      const row = existing.get(entry.id);
      if (!row) {
        store.insert({ ...entry, source: options.source } as never);
        counts.created += 1;
      } else if (options.source === 'ui' && row.source === 'file') {
        warnings.push(`"${entry.id}" was skipped, because config.yaml defines it.`);
        wanted.delete(entry.id);
      } else {
        const next = { ...entry, source: options.source };
        const current = Object.fromEntries(
          Object.keys(next).map((key) => [key, row[key as keyof Row]]),
        );
        if (sameJson(next, current)) continue;
        store.update(entry.id, next as unknown as Partial<Row>);
        counts.updated += 1;
      }
    }

    const removeMissing = options.source === 'file' || options.replace === true;
    for (const row of existing.values()) {
      if (!removeMissing || row.source !== options.source || wanted.has(row.id)) continue;
      store.remove(row.id);
      counts.removed += 1;
    }
    if (removeMissing) store.reorder([...wanted]);
    return counts;
  }

  #applyPages(document: ConfigDocument, options: ApplyOptions, warnings: string[]): Counts {
    const { pages, widgets } = this.#stores;
    const ownedByFile = new Set(
      pages
        .list()
        .filter((page) => page.source === 'file')
        .map((page) => page.id),
    );
    const previousWidgets = new Map(widgets.list().map((widget) => [widget.id, widget]));
    const entries = document.pages.map(({ widgets: _, ...page }) => page);
    const counts = this.#sync(pages, entries, options, warnings);

    for (const page of document.pages) {
      if (options.source === 'ui' && ownedByFile.has(page.id)) continue;
      widgets.removeByPage(page.id);
      for (const entry of page.widgets) {
        const { id, type, title, x, y, w, h } = entry;
        const definition = getWidgetDefinition(type);
        if (!definition) continue;
        const previous = previousWidgets.get(id);
        const stored = this.#seal(definition, entry.config, previous, type);
        // Another page can already have a card with this id.
        const freeId = widgets.has(id)
          ? uniqueId(id, type, (candidate) => widgets.has(candidate))
          : id;
        widgets.insert({ id: freeId, pageId: page.id, type, title, x, y, w, h, ...stored });
        this.#warnAboutSecrets(definition, stored, `Card "${id}"`, warnings);
      }
    }
    return counts;
  }

  #applyChannels(document: ConfigDocument, options: ApplyOptions, warnings: string[]): Counts {
    const { channels } = this.#stores;
    const entries = document.channels.map((channel) => {
      const definition = getChannelDefinition(channel.type);
      if (!definition) throw new Error(`Unknown channel type "${channel.type}"`);
      const previous = channels.get(channel.id);
      const stored = this.#seal(definition, channel.config, previous, channel.type);
      this.#warnAboutSecrets(definition, stored, `Channel "${channel.name}"`, warnings);
      // Encryption gives a new text every time. Keep the old one if the secrets are the same.
      const unchanged =
        previous && sameJson(this.#secrets.open(previous), this.#secrets.open(stored));
      return { ...channel, ...stored, ...(unchanged && { secrets: previous.secrets }) };
    });
    return this.#sync(channels, entries, options, warnings);
  }

  #seal(
    definition: { fields: Parameters<SecretConfig['seal']>[0] },
    config: Record<string, unknown>,
    previous: (StoredConfig & { type: string }) | undefined,
    type: string,
  ): StoredConfig {
    return this.#secrets.seal(
      definition.fields,
      config,
      previous?.type === type ? previous : undefined,
    );
  }

  #warnAboutSecrets(
    definition: Pick<NonNullable<ReturnType<typeof getChannelDefinition>>, 'config'>,
    stored: StoredConfig,
    label: string,
    warnings: string[],
  ): void {
    if (!definition.config.safeParse(this.#secrets.open(stored)).success) {
      warnings.push(`${label} needs its secrets. Enter them in the UI or in the file.`);
    }
  }

  /**
   * Users are matched by username. New users have no password until an admin sets one.
   * Users that leave the file are kept as normal UI users, so nobody loses an account by accident.
   */
  #applyUsers(document: ConfigDocument, options: ApplyOptions, warnings: string[]): Counts {
    const { users } = this.#stores;
    const counts: Counts = { created: 0, updated: 0, removed: 0 };
    for (const entry of document.users) {
      const user = users.getByUsername(entry.username);
      if (!user) {
        users.insert({
          ...entry,
          id: randomUUID(),
          passwordHash: null,
          source: options.source,
          createdAt: Date.now(),
          lastLoginAt: null,
        });
        counts.created += 1;
        warnings.push(`User "${entry.username}" needs a password before they can sign in.`);
      } else if (options.source === 'ui' && user.source === 'file') {
        warnings.push(`User "${entry.username}" was skipped, because config.yaml defines it.`);
      } else {
        const { displayName, role, disabled } = user;
        const current = { username: user.username, displayName, role, disabled };
        if (user.source === options.source && sameJson(current, entry)) continue;
        users.update(user.id, { ...entry, source: options.source });
        counts.updated += 1;
      }
    }
    if (options.source === 'file') {
      const listed = new Set(document.users.map((user) => user.username));
      for (const user of users.list()) {
        if (user.source === 'file' && !listed.has(user.username)) {
          users.update(user.id, { source: 'ui' });
        }
      }
    }
    return counts;
  }

  #checkReferences(document: ConfigDocument, warnings: string[]): void {
    const { services, channels } = this.#stores;
    for (const rule of document.alertRules) {
      for (const id of rule.channels) {
        if (!channels.has(id)) warnings.push(`Alert rule "${rule.id}": no channel "${id}".`);
      }
    }
    for (const item of [...document.alertRules, ...document.maintenance]) {
      for (const id of item.services) {
        if (!services.has(id)) warnings.push(`"${item.id}": no service "${id}".`);
      }
    }
  }
}
