/** `${NAME}`, `${NAME:-fallback}`, or the escaped form `$${`. */
const reference = /\$\$\{|\$\{([A-Za-z_][A-Za-z0-9_]*)(?::-([^}]*))?\}/g;

/** Replaces environment variable references in every string of a parsed YAML document. */
export function interpolate(value: unknown, env: NodeJS.ProcessEnv, errors: string[]): unknown {
  if (typeof value === 'string') {
    return value.replace(reference, (match, name: string | undefined, fallback?: string) => {
      if (name === undefined) return '${';
      const found = env[name];
      if (found !== undefined && found !== '') return found;
      if (fallback === undefined) errors.push(`Environment variable ${name} is not set`);
      return fallback ?? match;
    });
  }
  if (Array.isArray(value)) return value.map((entry) => interpolate(entry, env, errors));
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, entry]) => [key, interpolate(entry, env, errors)]),
    );
  }
  return value;
}

/** Escapes text that looks like a reference, so that an export can be imported unchanged. */
export function escapeReferences(value: unknown): unknown {
  if (typeof value === 'string') {
    // A function, because "$$" has a special meaning in a replacement string.
    return value.replaceAll('${', () => '$${');
  }
  if (Array.isArray(value)) return value.map(escapeReferences);
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, entry]) => [key, escapeReferences(entry)]),
    );
  }
  return value;
}
