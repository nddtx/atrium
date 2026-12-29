import { z } from 'zod';
import { optionalHttpUrlSchema } from './links.ts';

/**
 * Host names and addresses only. The first character may not be "-", so a host can never be
 * mistaken for a command line option by the ping program.
 */
export const hostSchema = z
  .string()
  .trim()
  .min(1)
  .max(253)
  .regex(/^[A-Za-z0-9_[][A-Za-z0-9._:%\]-]*$/, 'Enter a host name or IP address');

export const expectedStatusSchema = z
  .string()
  .trim()
  .regex(
    /^\d{3}(-\d{3})?(\s*,\s*\d{3}(-\d{3})?)*$/,
    'Use codes and ranges, for example 200-299,401',
  )
  .meta({ description: 'Accepted HTTP status codes and ranges, for example "200-299,401".' });

const timing = {
  interval: z
    .number()
    .int()
    .min(10)
    .max(86_400)
    .default(60)
    .meta({ description: 'Seconds between checks.' }),
  timeout: z
    .number()
    .int()
    .min(1)
    .max(120)
    .default(10)
    .meta({ description: 'Seconds before one attempt fails.' }),
  retries: z
    .number()
    .int()
    .min(0)
    .max(10)
    .default(1)
    .meta({ description: 'Extra attempts before a check counts as failed.' }),
};

export const dnsRecordTypes = ['A', 'AAAA', 'CNAME', 'MX', 'NS', 'TXT', 'SRV', 'PTR'] as const;

export const checkSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('none') }),
  z.strictObject({
    type: z.literal('http'),
    url: optionalHttpUrlSchema
      .default('')
      .meta({ description: "Defaults to the service's own URL." }),
    method: z.enum(['GET', 'HEAD', 'POST']).default('GET'),
    expectedStatus: expectedStatusSchema.default('200-299'),
    keyword: z.string().max(500).default(''),
    keywordMode: z.enum(['present', 'absent']).default('present'),
    followRedirects: z.boolean().default(true),
    ignoreTlsErrors: z.boolean().default(false),
    ...timing,
  }),
  z.strictObject({
    type: z.literal('tcp'),
    host: hostSchema,
    port: z.number().int().min(1).max(65_535),
    ...timing,
  }),
  z.strictObject({ type: z.literal('ping'), host: hostSchema, ...timing }),
  z.strictObject({
    type: z.literal('dns'),
    hostname: hostSchema,
    recordType: z.enum(dnsRecordTypes).default('A'),
    resolver: z
      .union([z.literal(''), hostSchema])
      .default('')
      .meta({ description: 'DNS server to ask. Empty uses the system resolver.' }),
    expectedValue: z
      .string()
      .max(500)
      .default('')
      .meta({ description: 'Fail unless one record contains this text.' }),
    ...timing,
  }),
]);

export type Check = z.infer<typeof checkSchema>;
export type ActiveCheck = Exclude<Check, { type: 'none' }>;
export type CheckType = Check['type'];
export type CheckOf<T extends CheckType> = Extract<Check, { type: T }>;

export const checkTypeLabels: Record<CheckType, string> = {
  none: 'No check',
  http: 'HTTP(S)',
  tcp: 'TCP port',
  ping: 'Ping (ICMP)',
  dns: 'DNS',
};

/** Checks an HTTP status against a list such as "200-299,401". */
export function matchesStatus(expected: string, status: number): boolean {
  return expected.split(',').some((part) => {
    const [from, to] = part.trim().split('-').map(Number);
    if (from === undefined || Number.isNaN(from)) return false;
    return status >= from && status <= (to ?? from);
  });
}

/**
 * - `none`: the service has no check
 * - `pending`: not checked yet
 * - `maintenance`: inside a maintenance window
 */
export type ServiceState = 'up' | 'down' | 'pending' | 'maintenance' | 'none';

export interface CheckSample {
  /** Unix time in milliseconds. */
  at: number;
  ok: boolean;
  latencyMs: number | null;
}

export interface Uptime {
  /** Fractions between 0 and 1, or null without data. */
  day: number | null;
  week: number | null;
  month: number | null;
}

export interface ServiceStatus {
  state: ServiceState;
  since: number | null;
  lastCheckAt: number | null;
  latencyMs: number | null;
  /** Only sent to users who can edit content, because it can contain internal addresses. */
  message: string | null;
  uptime: Uptime;
  /** The most recent results, oldest first. */
  recent: CheckSample[];
}
