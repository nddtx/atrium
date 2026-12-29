import type { z } from 'zod';

/** An error with a message that is safe to show to the user. */
export class HttpError extends Error {
  override name = 'HttpError';
  readonly status: number;
  readonly fields: Record<string, string> | undefined;

  constructor(status: number, message: string, fields?: Record<string, string>) {
    super(message);
    this.status = status;
    this.fields = fields;
  }
}

export const notFound = (what: string) => new HttpError(404, `${what} not found`);

/** Rejects a change to something that config.yaml defines. */
export function assertEditable(item: { source: 'ui' | 'file' }): void {
  if (item.source === 'file') {
    throw new HttpError(409, 'This item is defined in config.yaml. Change it in the file.');
  }
}

/** Parses request input, turning problems into a 400 response with one message per field. */
export function parseInput<S extends z.ZodType>(
  schema: S,
  input: unknown,
  pathPrefix = '',
): z.output<S> {
  const result = schema.safeParse(input ?? {});
  if (result.success) return result.data;
  const fields: Record<string, string> = {};
  for (const issue of result.error.issues) {
    fields[pathPrefix + issue.path.join('.')] ??= issue.message;
  }
  const [first] = Object.entries(fields);
  const message = first ? (first[0] ? `${first[0]}: ${first[1]}` : first[1]) : 'Invalid input';
  throw new HttpError(400, message, fields);
}

export function errorMessage(error: unknown): string {
  if (error instanceof AggregateError && error.errors.length > 0)
    return errorMessage(error.errors[0]);
  return error instanceof Error ? error.message : String(error);
}
