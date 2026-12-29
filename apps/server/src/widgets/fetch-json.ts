import { type OutboundOptions, outboundRequest } from '../lib/outbound.ts';

/** Requests a JSON document and explains what went wrong if that fails. */
export async function fetchJson(url: string, options: OutboundOptions = {}): Promise<unknown> {
  const response = await outboundRequest(url, {
    ...options,
    headers: { accept: 'application/json', ...options.headers },
    rejectLargeBody: true,
  });
  if (response.status < 200 || response.status >= 300) {
    throw new Error(`${new URL(url).host} answered with HTTP ${response.status}`);
  }
  try {
    return JSON.parse(response.body.toString('utf8'));
  } catch {
    throw new Error(`${new URL(url).host} did not answer with JSON`);
  }
}
