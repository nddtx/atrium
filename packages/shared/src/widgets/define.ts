import type { z } from 'zod';
import type { FieldDescriptor } from '../fields.ts';

/** What a card shows. Used to decide which services and bookmarks a visitor may see. */
export interface WidgetReferences {
  serviceIds?: string[];
  /** Group names. */
  serviceGroups?: string[];
  allServices?: boolean;
  bookmarkGroupIds?: string[];
  favoriteBookmarks?: boolean;
}

export interface WidgetDefinition<
  Type extends string = string,
  Config extends z.ZodObject = z.ZodObject,
> {
  /** Stored in the database and in config.yaml. Never change it after a release. */
  type: Type;
  name: string;
  description: string;
  /** Lucide icon name. */
  icon: string;
  category: 'Monitoring' | 'Links' | 'Information' | 'Tools';
  /** Grid units: the grid is 12 columns wide. */
  defaultSize: { w: number; h: number };
  minSize: { w: number; h: number };
  config: Config;
  /** The settings form. Every key must exist in `config`. */
  fields: readonly FieldDescriptor[];
  /** True if the card loads data from a provider in apps/server/src/widgets. */
  hasData?: boolean;
  /**
   * Config keys that visitors without edit rights receive. Leave it out to send all of them.
   * Secret keys are never sent.
   */
  publicKeys?: readonly string[];
  references?: (config: z.output<Config>) => WidgetReferences;
}

export function defineWidget<const Type extends string, Config extends z.ZodObject>(
  definition: WidgetDefinition<Type, Config>,
): WidgetDefinition<Type, Config> {
  return definition;
}
