import { z } from 'zod';
import { withOptionalSecrets } from './fields.ts';
import { idSchema } from './ids.ts';
import { iconSchema } from './links.ts';
import type { Role } from './roles.ts';
import { nameSchema } from './services.ts';
import { type WidgetDefinition, widgetDefinitions } from './widgets/index.ts';

export const GRID_COLUMNS = 12;

/**
 * - `public`: anyone, even without signing in
 * - `members`: everyone who is signed in
 * - `private`: admins, editors, and the viewers listed in `allowedUsers`
 */
export const visibilitySchema = z.enum(['public', 'members', 'private']);
export type Visibility = z.infer<typeof visibilitySchema>;

export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(2)
  .max(40)
  .regex(/^[a-z0-9][a-z0-9._-]*$/, 'Use lowercase letters, digits, ".", "-" and "_"');

export const pageInputSchema = z.strictObject({
  name: nameSchema,
  icon: iconSchema.default('lucide:layout-dashboard'),
  visibility: visibilitySchema.default('members'),
  allowedUsers: z
    .array(usernameSchema)
    .max(200)
    .default([])
    .meta({ description: 'Viewers who may open a private page.' }),
});
export type PageInput = z.infer<typeof pageInputSchema>;

export const placementSchema = z.strictObject({
  x: z
    .number()
    .int()
    .min(0)
    .max(GRID_COLUMNS - 1),
  y: z.number().int().min(0).max(10_000),
  w: z.number().int().min(1).max(GRID_COLUMNS),
  h: z.number().int().min(1).max(60),
});
export type Placement = z.infer<typeof placementSchema>;

export const widgetTitleSchema = z.string().trim().max(100);

/** One card in config.yaml. The `config` keys depend on `type`. */
export const widgetConfigSchema = z.discriminatedUnion(
  'type',
  (widgetDefinitions as readonly unknown[] as readonly WidgetDefinition[]).map((definition) =>
    z
      .strictObject({
        id: idSchema,
        type: z.literal(definition.type),
        title: widgetTitleSchema.default(''),
        ...placementSchema.shape,
        config: withOptionalSecrets(definition).prefault({}),
      })
      .meta({ title: definition.name, description: definition.description }),
  ) as unknown as [z.ZodObject, ...z.ZodObject[]],
) as unknown as z.ZodType<WidgetConfigEntry>;

export interface WidgetConfigEntry extends Placement {
  id: string;
  type: string;
  title: string;
  config: Record<string, unknown>;
}

export const pageConfigSchema = z.strictObject({
  id: idSchema,
  ...pageInputSchema.shape,
  widgets: z.array(widgetConfigSchema).max(200).default([]),
});
export type PageConfig = z.infer<typeof pageConfigSchema>;

export interface Viewer {
  username: string;
  role: Role;
}

/** The single rule for who can open a page. `viewer` is null for visitors who are not signed in. */
export function canViewPage(
  viewer: Viewer | null,
  page: { visibility: Visibility; allowedUsers: string[] },
): boolean {
  if (page.visibility === 'public') return true;
  if (viewer === null) return false;
  if (page.visibility === 'members' || viewer.role !== 'viewer') return true;
  return page.allowedUsers.includes(viewer.username);
}
