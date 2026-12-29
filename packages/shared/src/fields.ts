import { z } from 'zod';

/**
 * Describes one form field. Widgets and notification channels list their fields this way,
 * so the web app can render a settings form without type-specific code.
 */
export interface FieldDescriptor {
  /** Key in the config object. */
  key: string;
  label: string;
  type:
    | 'text'
    | 'url'
    | 'textarea'
    | 'code'
    | 'number'
    | 'switch'
    | 'select'
    | 'password'
    | 'service'
    | 'service-group'
    | 'bookmark-group'
    | 'time-zone'
    | 'list';
  help?: string;
  placeholder?: string;
  required?: boolean;
  /** Secret values are encrypted at rest and never sent back to the browser. */
  secret?: boolean;
  options?: readonly { value: string; label: string }[];
  min?: number;
  max?: number;
  step?: number;
  /** For `list`: the fields of each entry. */
  fields?: readonly FieldDescriptor[];
  /** Only show this field when another field has one of these values. */
  visibleWhen?: { key: string; in: readonly unknown[] };
}

/** Sent to the browser in place of a stored secret. Sending it back means "keep the stored value". */
export const SECRET_MASK = '********';

export function secretKeysOf(fields: readonly FieldDescriptor[]): string[] {
  return fields.filter((field) => field.secret).map((field) => field.key);
}

/** Start values for a new form. Required keys without a default become an empty text. */
export function initialConfig(config: z.ZodObject): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(config.shape).map(([key, schema]) => {
      const result = (schema as z.ZodType).safeParse(undefined);
      return [key, result.success ? result.data : ''];
    }),
  );
}

/**
 * The config schema for files, where secrets may be left out. A missing secret keeps the stored
 * value, which is different from an empty one, so defaults are removed too.
 */
export function withOptionalSecrets(definition: {
  config: z.ZodObject;
  fields: readonly FieldDescriptor[];
}): z.ZodObject {
  const shape: Record<string, z.ZodType> = {};
  for (const key of secretKeysOf(definition.fields)) {
    const schema = definition.config.shape[key];
    const inner = schema instanceof z.ZodDefault ? schema.unwrap() : schema;
    shape[key] = (inner as z.ZodType).optional().meta({
      description: 'Secret. Use an environment variable, for example ${MY_SECRET}.',
    });
  }
  return definition.config.extend(shape);
}
