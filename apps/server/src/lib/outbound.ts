import { type LookupAddress, type LookupOptions, lookup } from 'node:dns';
import { BlockList, isIP } from 'node:net';
import { Agent, request } from 'undici';

/**
 * HTTP client for every request the server makes on behalf of users: checks, feeds, APIs, webhooks.
 *
 * Private addresses are allowed on purpose, because monitoring them is the point of the app.
 * Link-local addresses are blocked, because cloud providers serve credentials there.
 */
const blocked = new BlockList();
blocked.addSubnet('169.254.0.0', 16, 'ipv4');
blocked.addSubnet('fe80::', 10, 'ipv6');
blocked.addAddress('fd00:ec2::254', 'ipv6');

export function isBlockedAddress(address: string): boolean {
  const family = isIP(address);
  return family !== 0 && blocked.check(address, family === 6 ? 'ipv6' : 'ipv4');
}

type LookupCallback = (
  error: NodeJS.ErrnoException | null,
  address: string | LookupAddress[],
  family?: number,
) => void;

/** A DNS lookup that refuses blocked addresses, so a host name cannot be used to reach them. */
export function guardedLookup(hostname: string, options: LookupOptions, callback: LookupCallback) {
  lookup(hostname, { ...options, all: true }, (error, addresses) => {
    if (error) return callback(error, []);
    const allowed = addresses.filter((entry) => !isBlockedAddress(entry.address));
    const [first] = allowed;
    if (!first) return callback(new Error(`${hostname} resolves to a blocked address`), []);
    if (options.all) return callback(null, allowed);
    callback(null, first.address, first.family);
  });
}

const connect = { lookup: guardedLookup as never };
const strictAgent = new Agent({ connect });
const lenientAgent = new Agent({ connect: { ...connect, rejectUnauthorized: false } });

export interface OutboundOptions {
  method?: 'GET' | 'HEAD' | 'POST' | 'PUT';
  headers?: Record<string, string>;
  body?: string;
  timeoutMs?: number;
  /** Reading stops here. Longer bodies are cut off, or rejected with `rejectLargeBody`. */
  maxBytes?: number;
  rejectLargeBody?: boolean;
  followRedirects?: boolean;
  ignoreTlsErrors?: boolean;
}

export interface OutboundResponse {
  status: number;
  headers: Record<string, string | string[] | undefined>;
  body: Buffer;
}

const MAX_REDIRECTS = 5;
const redirectCodes = new Set([301, 302, 303, 307, 308]);

async function readBody(
  stream: AsyncIterable<Buffer> & { destroy(error?: Error): unknown },
  options: OutboundOptions,
): Promise<Buffer> {
  const maxBytes = options.maxBytes ?? 1_000_000;
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of stream) {
    size += chunk.length;
    chunks.push(chunk);
    if (size >= maxBytes) {
      stream.destroy();
      if (options.rejectLargeBody) throw new Error('The response is too large');
      break;
    }
  }
  return Buffer.concat(chunks).subarray(0, maxBytes);
}

export async function outboundRequest(
  address: string,
  options: OutboundOptions = {},
): Promise<OutboundResponse> {
  const timeoutMs = options.timeoutMs ?? 10_000;
  const signal = AbortSignal.timeout(timeoutMs);
  let url = new URL(address);
  let { method = 'GET', headers = {}, body } = options;

  try {
    for (let hop = 0; ; hop += 1) {
      if (isBlockedAddress(url.hostname.replace(/^\[|\]$/g, ''))) {
        throw new Error(`${url.hostname} is a blocked address`);
      }
      const response = await request(url, {
        method,
        headers: { 'user-agent': 'Atrium', accept: '*/*', ...headers },
        ...(body !== undefined && { body }),
        signal,
        dispatcher: options.ignoreTlsErrors ? lenientAgent : strictAgent,
      });

      const location = response.headers.location;
      const redirected = redirectCodes.has(response.statusCode) && typeof location === 'string';
      if (!redirected || options.followRedirects === false) {
        return {
          status: response.statusCode,
          headers: response.headers,
          body: await readBody(response.body, options),
        };
      }

      await response.body.dump();
      if (hop >= MAX_REDIRECTS) throw new Error('Too many redirects');
      const next = new URL(location, url);
      if (next.protocol !== 'http:' && next.protocol !== 'https:') {
        throw new Error(`Redirected to an unsupported address (${next.protocol})`);
      }
      // Custom headers can hold credentials, so they never follow a redirect to another origin.
      if (next.origin !== url.origin) headers = {};
      if (response.statusCode !== 307 && response.statusCode !== 308 && method !== 'HEAD') {
        method = 'GET';
        body = undefined;
      }
      url = next;
    }
  } catch (error) {
    if (signal.aborted) throw new Error(`No answer within ${timeoutMs / 1000} s`);
    throw error;
  }
}

/** Parses "Name: value" lines into headers. */
export function parseHeaderLines(text: string): Record<string, string> {
  const headers: Record<string, string> = {};
  for (const line of text.split(/\r?\n/)) {
    if (line.trim() === '') continue;
    const separator = line.indexOf(':');
    const name = line.slice(0, separator).trim();
    if (separator < 1 || !/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(name)) {
      throw new Error(`Invalid header line "${line.slice(0, 20)}…". Use "Name: value".`);
    }
    headers[name.toLowerCase()] = line.slice(separator + 1).trim();
  }
  return headers;
}
