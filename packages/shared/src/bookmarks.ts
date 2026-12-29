import { z } from 'zod';
import { idSchema } from './ids.ts';
import { iconSchema, linkSchema } from './links.ts';
import { nameSchema } from './services.ts';

export const bookmarkSchema = z.strictObject({
  name: nameSchema,
  url: linkSchema,
  icon: iconSchema.default(''),
  description: z.string().trim().max(300).default(''),
  favorite: z.boolean().default(false),
});
export type Bookmark = z.infer<typeof bookmarkSchema>;

export const bookmarkGroupInputSchema = z.strictObject({
  name: nameSchema,
  icon: iconSchema.default(''),
  links: z.array(bookmarkSchema).max(200).default([]),
});
export type BookmarkGroupInput = z.infer<typeof bookmarkGroupInputSchema>;

export const bookmarkGroupConfigSchema = z.strictObject({
  id: idSchema,
  ...bookmarkGroupInputSchema.shape,
});
export type BookmarkGroupConfig = z.infer<typeof bookmarkGroupConfigSchema>;
