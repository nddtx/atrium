import { z } from 'zod';
import { checkSchema } from './checks.ts';
import { idSchema } from './ids.ts';
import { iconSchema, optionalLinkSchema } from './links.ts';

export const nameSchema = z.string().trim().min(1, 'Enter a name').max(100);

/** Group names are plain text: services with the same group text belong together. */
export const serviceInputSchema = z.strictObject({
  name: nameSchema,
  url: optionalLinkSchema.default(''),
  icon: iconSchema.default(''),
  description: z.string().trim().max(300).default(''),
  group: z.string().trim().max(60).default(''),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
  kind: z
    .enum(['internal', 'external'])
    .default('internal')
    .meta({ description: 'Self-hosted (internal) or a third-party site (external).' }),
  check: checkSchema.default({ type: 'none' }),
});
export type ServiceInput = z.infer<typeof serviceInputSchema>;

export const serviceConfigSchema = z.strictObject({ id: idSchema, ...serviceInputSchema.shape });
export type ServiceConfig = z.infer<typeof serviceConfigSchema>;
