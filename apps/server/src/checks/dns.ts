import { Resolver } from 'node:dns/promises';
import type { CheckOf } from '@atrium/shared';
import { type CheckOutcome, failed, succeeded } from './types.ts';

/** Turns the different record shapes of node:dns into text, for example "10 mail.example.com". */
function formatRecord(record: unknown): string {
  if (typeof record === 'string') return record;
  if (Array.isArray(record)) return record.join('');
  return Object.values(record as Record<string, unknown>).join(' ');
}

export async function checkDns(check: CheckOf<'dns'>): Promise<CheckOutcome> {
  const resolver = new Resolver({ timeout: check.timeout * 1000, tries: 1 });
  if (check.resolver) resolver.setServers([check.resolver]);

  const start = performance.now();
  const answer = await resolver.resolve(check.hostname, check.recordType);
  const latency = performance.now() - start;
  const records = (Array.isArray(answer) ? answer : [answer]).map(formatRecord);

  if (check.expectedValue && !records.some((record) => record.includes(check.expectedValue))) {
    return failed(`No ${check.recordType} record contains "${check.expectedValue}"`, latency);
  }
  return succeeded(latency, records.slice(0, 3).join(', '));
}
