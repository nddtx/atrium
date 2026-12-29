import type { z } from 'zod';
import type { WidgetDefinition, WidgetReferences } from './define.ts';
import {
  calendarWidget,
  clockWidget,
  noteWidget,
  rssWidget,
  weatherWidget,
} from './information.ts';
import { bookmarksWidget, searchWidget } from './links.ts';
import { serviceGroupWidget, serviceWidget, systemWidget } from './monitoring.ts';
import { customApiWidget, iframeWidget } from './tools.ts';

export type * from './data.ts';
export { defineWidget, type WidgetDefinition, type WidgetReferences } from './define.ts';

/** Every widget type. Add new definitions here. */
export const widgetDefinitions = [
  serviceWidget,
  serviceGroupWidget,
  systemWidget,
  bookmarksWidget,
  searchWidget,
  clockWidget,
  weatherWidget,
  noteWidget,
  rssWidget,
  calendarWidget,
  iframeWidget,
  customApiWidget,
] as const;

type Definition = (typeof widgetDefinitions)[number];
export type WidgetType = Definition['type'];
export type WidgetConfig<T extends WidgetType> = z.output<
  Extract<Definition, { type: T }>['config']
>;

const definitionsByType = new Map<string, WidgetDefinition>(
  widgetDefinitions.map((definition) => [
    definition.type,
    definition as unknown as WidgetDefinition,
  ]),
);

export function getWidgetDefinition(type: string): WidgetDefinition | undefined {
  return definitionsByType.get(type);
}

export function widgetReferences(type: string, config: unknown): WidgetReferences {
  const definition = getWidgetDefinition(type);
  if (!definition?.references) return {};
  const parsed = definition.config.safeParse(config);
  return parsed.success ? definition.references(parsed.data) : {};
}
