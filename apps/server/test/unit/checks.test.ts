import { once } from 'node:events';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { type ActiveCheck, type Check, checkSchema } from '@atrium/shared';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { parsePingTime } from '../../src/checks/ping.ts';
import { runCheck } from '../../src/checks/run-check.ts';
import { failed, succeeded } from '../../src/checks/types.ts';
import { isBlockedAddress, outboundRequest, parseHeaderLines } from '../../src/lib/outbound.ts';

let server: Server;
let other: Server;
let base: string;
let otherBase: string;

const listen = async (target: Server) => {
  target.listen(0, '127.0.0.1');
  await once(target, 'listening');
  return `http://127.0.0.1:${(target.address() as AddressInfo).port}`;
};

beforeAll(async () => {
  other = createServer((request, response) => response.end(JSON.stringify(request.headers)));
  otherBase = await listen(other);
  server = createServer((request, response) => {
    if (request.url === '/ok') return response.end('all systems nominal');
    if (request.url === '/moved') return response.writeHead(302, { location: '/ok' }).end();
    if (request.url === '/away') return response.writeHead(302, { location: otherBase }).end();
    if (request.url === '/loop') return response.writeHead(302, { location: '/loop' }).end();
    if (request.url === '/slow') return;
    response.writeHead(503).end('broken');
  });
  base = await listen(server);
});
afterAll(() => {
  server.closeAllConnections();
  server.close();
  other.close();
});

const check = (input: object) =>
  checkSchema.parse({ retries: 0, timeout: 1, ...input }) as ActiveCheck;
const http = (path: string, input: object = {}) =>
  runCheck(check({ type: 'http', url: base + path, ...input }), '');

describe('HTTP check', () => {
  it('accepts the expected status and measures the time', async () => {
    const outcome = await http('/ok');
    expect(outcome).toMatchObject({ ok: true, message: 'HTTP 200' });
    expect(outcome.latencyMs).toBeGreaterThanOrEqual(0);
  });
  it("falls back to the service's address", async () => {
    expect((await runCheck(check({ type: 'http' }), `${base}/ok`)).ok).toBe(true);
  });
  it('reports an unexpected status', async () => {
    expect(await http('/broken')).toMatchObject({
      ok: false,
      message: 'HTTP 503, expected 200-299',
    });
    expect((await http('/broken', { expectedStatus: '500-599' })).ok).toBe(true);
  });
  it('looks for a keyword', async () => {
    expect((await http('/ok', { keyword: 'nominal' })).ok).toBe(true);
    expect((await http('/ok', { keyword: 'error' })).message).toBe('Keyword "error" not found');
    expect((await http('/ok', { keyword: 'nominal', keywordMode: 'absent' })).ok).toBe(false);
  });
  it('follows redirects only if asked to', async () => {
    expect((await http('/moved')).ok).toBe(true);
    expect((await http('/moved', { followRedirects: false })).message).toContain('HTTP 302');
    expect((await http('/loop')).message).toBe('Too many redirects');
  });
  it('times out', async () => {
    expect(await http('/slow')).toMatchObject({ ok: false, message: 'No answer within 1 s' });
  });
});

describe('TCP check', () => {
  it('tells open and closed ports apart', async () => {
    const port = Number(new URL(base).port);
    expect((await runCheck(check({ type: 'tcp', host: '127.0.0.1', port }), '')).ok).toBe(true);
    const closed = await runCheck(check({ type: 'tcp', host: '127.0.0.1', port: 1 }), '');
    expect(closed).toMatchObject({ ok: false, latencyMs: null });
  });
});

describe('retries', () => {
  const retrying = { ...check({ type: 'ping', host: 'example.com' }), retries: 2 } as Check;

  it('stops at the first success', async () => {
    const attempt = vi
      .fn()
      .mockResolvedValueOnce(failed('no'))
      .mockRejectedValueOnce(new Error('crash'))
      .mockResolvedValueOnce(succeeded(5, 'yes'));
    const outcome = await runCheck(retrying as ActiveCheck, '', { retryDelayMs: 0, attempt });
    expect(outcome.ok).toBe(true);
    expect(attempt).toHaveBeenCalledTimes(3);
  });
  it('gives up after the last retry', async () => {
    const attempt = vi.fn().mockRejectedValue(new Error('crash'));
    const outcome = await runCheck(retrying as ActiveCheck, '', { retryDelayMs: 0, attempt });
    expect(outcome).toEqual({ ok: false, latencyMs: null, message: 'crash' });
    expect(attempt).toHaveBeenCalledTimes(3);
  });
});

describe('ping output', () => {
  it.each([
    ['64 bytes from 1.1.1.1: icmp_seq=1 ttl=57 time=4.21 ms', 4.21],
    ['Reply from 1.1.1.1: bytes=32 time=12ms TTL=57', 12],
    ['Reply from ::1: time<1ms', 1],
    ['Request timed out.', null],
  ])('reads %s', (output, expected) => {
    expect(parsePingTime(output)).toBe(expected);
  });
});

describe('outbound requests', () => {
  it('blocks link-local addresses', async () => {
    expect(isBlockedAddress('169.254.169.254')).toBe(true);
    expect(isBlockedAddress('::ffff:169.254.169.254')).toBe(true);
    expect(isBlockedAddress('fe80::1')).toBe(true);
    expect(isBlockedAddress('192.168.1.1')).toBe(false);
    await expect(outboundRequest('http://169.254.169.254/latest')).rejects.toThrow('blocked');
  });
  it('does not send custom headers to another origin', async () => {
    const response = await outboundRequest(`${base}/away`, {
      headers: { authorization: 'secret' },
    });
    expect(response.body.toString()).not.toContain('secret');
  });
  it('parses header lines', () => {
    expect(parseHeaderLines('Authorization: Bearer a:b\n\nX-Test: 1')).toEqual({
      authorization: 'Bearer a:b',
      'x-test': '1',
    });
    expect(() => parseHeaderLines('nonsense')).toThrow('Invalid header line');
  });
});
