import {
  type ConfigDocument,
  getChannelDefinition,
  getWidgetDefinition,
  type Placement,
} from '@atrium/shared';
import { stringify } from 'yaml';
import type { Stores } from '../db/stores/index.ts';
import type { SecretConfig, StoredConfig } from '../lib/secret-config.ts';
import type { SettingsService } from '../settings.ts';
import { escapeReferences } from './interpolate.ts';

/** Removes the columns that only matter inside the database. */
function withoutInternals<T extends { position: number; source: unknown }>(row: T) {
  const { position: _position, source: _source, ...entry } = row;
  return entry;
}

/** Collects the current configuration, from the UI and from config.yaml together. */
export function exportDocument(
  stores: Stores,
  settings: SettingsService,
  secrets: SecretConfig,
  options: { includeSecrets: boolean },
): ConfigDocument {
  const configOf = (stored: StoredConfig) =>
    options.includeSecrets ? secrets.open(stored) : stored.config;
  return {
    version: 1,
    settings: settings.values,
    services: stores.services.list().map(withoutInternals),
    bookmarks: stores.bookmarkGroups.list().map(withoutInternals),
    pages: stores.pages.list().map((page) => ({
      ...withoutInternals(page),
      widgets: stores.widgets
        .listByPage(page.id)
        .filter((widget) => getWidgetDefinition(widget.type))
        .map((widget) => {
          const { x, y, w, h } = widget satisfies Placement;
          const { id, type, title } = widget;
          return { id, type, title, x, y, w, h, config: configOf(widget) };
        }),
    })),
    channels: stores.channels
      .list()
      .filter((channel) => getChannelDefinition(channel.type))
      .map((channel) => {
        const { id, name, type, enabled } = channel;
        return { id, name, type, enabled, config: configOf(channel) } as never;
      }),
    alertRules: stores.alertRules.list().map(withoutInternals),
    maintenance: stores.maintenance.list().map(withoutInternals),
    users: stores.users.list().map(({ username, displayName, role, disabled }) => ({
      username,
      displayName,
      role,
      disabled,
    })),
  };
}

const SCHEMA_URL =
  'https://raw.githubusercontent.com/nddtx/atrium/main/docs/schema/config.schema.json';

export function toYaml(document: ConfigDocument): string {
  const header = [
    `# yaml-language-server: $schema=${SCHEMA_URL}`,
    '# Atrium configuration. See docs/configuration.md for the meaning of each key.',
    '',
  ].join('\n');
  return header + stringify(escapeReferences(document), { lineWidth: 100 });
}
