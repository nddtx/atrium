import { outboundRequest } from '../lib/outbound.ts';

/** Sends a request to a notification service and turns an error status into a readable error. */
export async function post(
  url: string,
  options: { method?: 'POST' | 'PUT'; headers?: Record<string, string>; body: string },
): Promise<void> {
  const response = await outboundRequest(url, {
    method: 'POST',
    ...options,
    timeoutMs: 15_000,
    maxBytes: 2000,
  });
  if (response.status >= 200 && response.status < 300) return;
  const answer = response.body.toString('utf8').replace(/\s+/g, ' ').trim().slice(0, 200);
  throw new Error(`HTTP ${response.status}${answer ? `: ${answer}` : ''}`);
}
