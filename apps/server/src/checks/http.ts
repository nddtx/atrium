import { type CheckOf, matchesStatus } from '@atrium/shared';
import { outboundRequest } from '../lib/outbound.ts';
import { type CheckOutcome, failed, succeeded } from './types.ts';

export async function checkHttp(check: CheckOf<'http'>, serviceUrl: string): Promise<CheckOutcome> {
  const url = check.url || serviceUrl;
  if (!/^https?:/.test(url)) return failed('No http(s) address to check');

  const start = performance.now();
  const response = await outboundRequest(url, {
    method: check.method,
    timeoutMs: check.timeout * 1000,
    followRedirects: check.followRedirects,
    ignoreTlsErrors: check.ignoreTlsErrors,
    maxBytes: check.keyword ? 2_000_000 : 1024,
  });
  const latency = performance.now() - start;

  if (!matchesStatus(check.expectedStatus, response.status)) {
    return failed(`HTTP ${response.status}, expected ${check.expectedStatus}`, latency);
  }
  if (check.keyword) {
    const found = response.body.toString('utf8').includes(check.keyword);
    if (found !== (check.keywordMode === 'present')) {
      return failed(`Keyword "${check.keyword}" ${found ? 'found' : 'not found'}`, latency);
    }
  }
  return succeeded(latency, `HTTP ${response.status}`);
}
