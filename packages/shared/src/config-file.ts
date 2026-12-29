import { z } from 'zod';
import { alertRuleConfigSchema, maintenanceConfigSchema } from './alerts.ts';
import { bookmarkGroupConfigSchema } from './bookmarks.ts';
import { channelConfigSchema } from './channels.ts';
import { pageConfigSchema } from './pages.ts';
import { serviceConfigSchema } from './services.ts';
import { settingsPatchSchema } from './settings.ts';
import { userConfigSchema } from './users.ts';

export const CONFIG_VERSION = 1;

function uniqueBy<T extends z.ZodType>(item: T, key: string) {
  return z
    .array(item)
    .superRefine((entries, context) => {
      const seen = new Set<unknown>();
      entries.forEach((entry, index) => {
        const value = (entry as Record<string, unknown>)[key];
        if (seen.has(value)) {
          context.addIssue({
            code: 'custom',
            message: `Duplicate ${key} "${value}"`,
            path: [index, key],
          });
        }
        seen.add(value);
      });
    })
    .default([]);
}

/** Card ids are unique across all pages, because the API addresses cards without their page. */
const pagesSchema = uniqueBy(pageConfigSchema, 'id').superRefine((pages, context) => {
  const seen = new Set<string>();
  pages.forEach((page, pageIndex) => {
    page.widgets.forEach((widget, index) => {
      if (seen.has(widget.id)) {
        context.addIssue({
          code: 'custom',
          message: `Duplicate card id "${widget.id}"`,
          path: [pageIndex, 'widgets', index, 'id'],
        });
      }
      seen.add(widget.id);
    });
  });
});

/** The format of config.yaml, of exports and of imports. */
export const configDocumentSchema = z.strictObject({
  version: z.literal(CONFIG_VERSION).default(CONFIG_VERSION),
  settings: settingsPatchSchema.default({}),
  services: uniqueBy(serviceConfigSchema, 'id'),
  bookmarks: uniqueBy(bookmarkGroupConfigSchema, 'id'),
  pages: pagesSchema,
  channels: uniqueBy(channelConfigSchema, 'id'),
  alertRules: uniqueBy(alertRuleConfigSchema, 'id'),
  maintenance: uniqueBy(maintenanceConfigSchema, 'id'),
  users: uniqueBy(userConfigSchema, 'username'),
});
export type ConfigDocument = z.output<typeof configDocumentSchema>;

/** JSON Schema for editors. Served at /api/config/schema and committed under docs/schema. */
export function configJsonSchema(): Record<string, unknown> {
  return {
    ...z.toJSONSchema(configDocumentSchema, { io: 'input', unrepresentable: 'any' }),
    title: 'Atrium configuration',
    description: 'Configuration file for the Atrium dashboard (config.yaml).',
  };
}
