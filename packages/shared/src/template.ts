/**
 * A small template language for the custom API card and the webhook channel.
 *
 *   {{ path.to[0].value }}            insert a value
 *   {{ temp | round:1 }}              pass it through a filter
 *   {{ name | default:"-" | upper }}  chain filters
 *
 * There is no code execution: paths only read own properties, and filters come from the table below.
 */
export class TemplateError extends Error {
  override name = 'TemplateError';
}

type FilterArg = string | number;
type Filter = (value: unknown, ...args: FilterArg[]) => unknown;

function toNumber(value: unknown): number {
  const number = typeof value === 'number' ? value : Number.parseFloat(String(value));
  if (Number.isNaN(number)) throw new TemplateError(`"${toText(value)}" is not a number`);
  return number;
}

function toText(value: unknown): string {
  if (value === null || value === undefined) return '';
  return typeof value === 'object' ? JSON.stringify(value) : String(value);
}

function formatBytes(value: unknown): string {
  const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
  let size = toNumber(value);
  let unit = 0;
  while (Math.abs(size) >= 1024 && unit < units.length - 1) {
    size /= 1024;
    unit += 1;
  }
  return `${size.toFixed(unit === 0 ? 0 : 1)} ${units[unit]}`;
}

export const templateFilters: Record<string, Filter> = {
  round: (value, digits = 0) => toNumber(value).toFixed(Number(digits)),
  multiply: (value, factor = 1) => toNumber(value) * Number(factor),
  divide: (value, divisor = 1) => toNumber(value) / Number(divisor),
  number: (value) => toNumber(value).toLocaleString('en-US'),
  bytes: formatBytes,
  percent: (value, digits = 0) => `${(toNumber(value) * 100).toFixed(Number(digits))}%`,
  upper: (value) => toText(value).toUpperCase(),
  lower: (value) => toText(value).toLowerCase(),
  truncate: (value, length = 50) => {
    const text = toText(value);
    return text.length > Number(length) ? `${text.slice(0, Number(length))}…` : text;
  },
  default: (value, fallback = '') =>
    value === null || value === undefined || value === '' ? fallback : value,
  join: (value, separator = ', ') =>
    Array.isArray(value) ? value.map(toText).join(String(separator)) : value,
  length: (value) => (Array.isArray(value) || typeof value === 'string' ? value.length : 0),
  json: (value) => JSON.stringify(value ?? null),
};

const pathPattern = /[^.[\]]+/g;

/** Reads `a.b[0].c` from plain data. A missing step gives undefined. */
export function readPath(data: unknown, path: string): unknown {
  let current = data;
  for (const key of path.match(pathPattern) ?? []) {
    if (current === null || typeof current !== 'object' || !Object.hasOwn(current, key)) {
      return undefined;
    }
    current = (current as Record<string, unknown>)[key];
  }
  return current;
}

/** Splits on `separator`, ignoring separators inside double quotes. */
function splitOutsideQuotes(text: string, separator: string): string[] {
  const parts: string[] = [];
  let current = '';
  let quoted = false;
  for (const char of text) {
    if (char === '"') quoted = !quoted;
    if (char === separator && !quoted) {
      parts.push(current);
      current = '';
    } else {
      current += char;
    }
  }
  if (quoted) throw new TemplateError(`Missing closing quote in "${text.trim()}"`);
  return [...parts, current].map((part) => part.trim());
}

function parseArg(text: string): FilterArg {
  if (text.startsWith('"') && text.endsWith('"') && text.length >= 2) return text.slice(1, -1);
  const number = Number(text);
  return text !== '' && !Number.isNaN(number) ? number : text;
}

function evaluate(expression: string, data: unknown): string {
  const [path = '', ...filters] = splitOutsideQuotes(expression, '|');
  let value = readPath(data, path);
  for (const filter of filters) {
    const [name = '', ...rest] = splitOutsideQuotes(filter, ':');
    if (!Object.hasOwn(templateFilters, name)) throw new TemplateError(`Unknown filter "${name}"`);
    const args = rest.length > 0 ? splitOutsideQuotes(rest.join(':'), ',').map(parseArg) : [];
    value = templateFilters[name]?.(value, ...args);
  }
  return toText(value);
}

export function renderTemplate(template: string, data: unknown): string {
  return template.replace(/\{\{(.*?)\}\}/gs, (_, expression: string) => evaluate(expression, data));
}
