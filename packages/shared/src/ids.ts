import { z } from 'zod';

/** Ids are readable slugs, because they also appear in config.yaml. */
export const idSchema = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[a-z0-9][a-z0-9_-]*$/, 'Use lowercase letters, digits, "-" and "_"')
  .meta({ description: 'Stable identifier: lowercase letters, digits, "-" and "_".' });

/** Turns a display name into an id. Returns an empty string if nothing usable is left. */
export function slugify(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
    .replace(/-+$/, '');
}

/** Returns a slug for `name` that `isTaken` does not claim, adding a number when needed. */
export function uniqueId(name: string, fallback: string, isTaken: (id: string) => boolean): string {
  const base = slugify(name) || fallback;
  if (!isTaken(base)) return base;
  let suffix = 2;
  while (isTaken(`${base}-${suffix}`)) suffix += 1;
  return `${base}-${suffix}`;
}
