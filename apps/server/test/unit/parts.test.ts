import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { SECRET_MASK } from '@atrium/shared';
import { describe, expect, it } from 'vitest';
import { LoginLimiter } from '../../src/auth/login-limiter.ts';
import { hashPassword, verifyPassword } from '../../src/auth/passwords.ts';
import { DockerDiscovery, suggestService } from '../../src/docker/discovery.ts';
import { detectImageType } from '../../src/icons/library.ts';
import { sanitizeCss } from '../../src/lib/css.ts';
import { SecretBox } from '../../src/lib/secret-box.ts';
import { SecretConfig } from '../../src/lib/secret-config.ts';
import { MINUTE } from '../../src/lib/time.ts';
import { parseCalendar } from '../../src/widgets/calendar.ts';
import { parseFeed } from '../../src/widgets/rss.ts';
import { conditionFromOpenWeatherMap, conditionFromWmo } from '../../src/widgets/weather.ts';

describe('passwords', () => {
  it('uses argon2id and verifies', async () => {
    const hash = await hashPassword('correct horse');
    expect(hash).toMatch(/^\$argon2id\$/);
    expect(await verifyPassword(hash, 'correct horse')).toBe(true);
    expect(await verifyPassword(hash, 'wrong')).toBe(false);
    expect(await verifyPassword(null, 'anything')).toBe(false);
  });
});

describe('LoginLimiter', () => {
  it('blocks an address and account after five failures, for a while', () => {
    const limiter = new LoginLimiter();
    for (let i = 0; i < 5; i += 1) limiter.recordFailure('1.1.1.1', 'ann', i);
    expect(limiter.retryAfter('1.1.1.1', 'ann', 10)).toBeGreaterThan(0);
    expect(limiter.retryAfter('1.1.1.1', 'bob', 10)).toBe(0);
    expect(limiter.retryAfter('2.2.2.2', 'ann', 10)).toBe(0);
    expect(limiter.retryAfter('1.1.1.1', 'ann', 16 * MINUTE)).toBe(0);
  });
  it('blocks an address that tries many accounts', () => {
    const limiter = new LoginLimiter();
    for (let i = 0; i < 20; i += 1) limiter.recordFailure('1.1.1.1', `user${i}`, i);
    expect(limiter.retryAfter('1.1.1.1', 'new', 30)).toBeGreaterThan(0);
  });
});

describe('secrets', () => {
  const box = new SecretBox(randomBytes(32));
  const secrets = new SecretConfig(box);
  const fields = [
    { key: 'topic', label: 'Topic', type: 'text' },
    { key: 'token', label: 'Token', type: 'password', secret: true },
  ] as const;

  it('encrypts with a fresh nonce and detects changes', () => {
    const text = box.encrypt('hunter2');
    expect(text).not.toContain('hunter2');
    expect(box.encrypt('hunter2')).not.toBe(text);
    expect(box.decrypt(text)).toBe('hunter2');
    expect(() => new SecretBox(randomBytes(32)).decrypt(text)).toThrow();
  });
  it('masks, keeps, replaces and clears secrets', () => {
    const first = secrets.seal(fields, { topic: 'a', token: 's3cret' });
    expect(JSON.stringify(first)).not.toContain('s3cret');
    expect(secrets.mask(first)).toEqual({ topic: 'a', token: SECRET_MASK });

    const kept = secrets.seal(fields, { topic: 'b', token: SECRET_MASK }, first);
    expect(secrets.open(kept)).toEqual({ topic: 'b', token: 's3cret' });
    expect(secrets.open(secrets.seal(fields, { topic: 'b' }, first)).token).toBe('s3cret');
    expect(secrets.open(secrets.seal(fields, { topic: 'b', token: 'new' }, first)).token).toBe(
      'new',
    );
    expect(secrets.seal(fields, { topic: 'b', token: '' }, first).secrets).toBeNull();
  });
  it('treats secrets from another key as missing', () => {
    const foreign = new SecretConfig(new SecretBox(randomBytes(32))).seal(fields, { token: 'x' });
    expect(secrets.isReadable(foreign)).toBe(false);
    expect(secrets.open(foreign)).toEqual({});
  });
});

describe('sanitizeCss', () => {
  it('removes imports, markup and script addresses', () => {
    const css = sanitizeCss(
      '@import url(https://x.org/a.css); .a{color:red} </style><script>alert(1)</script> .b{background:url(javascript:x)}',
    );
    expect(css).toContain('.a{color:red}');
    expect(css).not.toMatch(/@import|<|javascript:/);
  });
});

describe('detectImageType', () => {
  it('looks at the content', () => {
    expect(detectImageType(Buffer.from('<svg xmlns="x"></svg>'))).toBe('svg');
    expect(detectImageType(Buffer.from('<?xml version="1.0"?><svg/>'))).toBe('svg');
    expect(detectImageType(Buffer.from('<html><svg></svg></html>'))).toBeNull();
    expect(detectImageType(Buffer.from('plain text'))).toBeNull();
  });
});

describe('feeds', () => {
  it('reads RSS', () => {
    const feed = parseFeed(
      `<rss><channel><title>News</title><item><title>2024</title><link>/a</link>
       <pubDate>Mon, 06 Jul 2026 10:00:00 GMT</pubDate></item></channel></rss>`,
      'https://example.com/feed',
    );
    expect(feed.entries).toEqual([
      {
        title: '2024',
        link: 'https://example.com/a',
        publishedAt: Date.parse('2026-07-06T10:00:00Z'),
      },
    ]);
  });
  it('reads Atom and drops unsafe links', () => {
    const feed = parseFeed(
      `<feed><title>Blog</title>
       <entry><title type="html">&lt;b&gt;Hi&lt;/b&gt;</title><link rel="self" href="https://a/self"/>
       <link rel="alternate" href="https://a/post"/></entry>
       <entry><title>Bad</title><link href="javascript:alert(1)"/></entry></feed>`,
      'https://a/',
    );
    expect(feed.entries.map(({ title, link }) => [title, link])).toEqual([
      ['Hi', 'https://a/post'],
      ['Bad', ''],
    ]);
  });
  it('rejects other documents', () => {
    expect(() => parseFeed('<html></html>', 'https://a/')).toThrow('does not contain');
  });
});

describe('calendars', () => {
  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'BEGIN:VEVENT',
    'UID:1',
    'DTSTART:20260701T100000Z',
    'DTEND:20260701T110000Z',
    'RRULE:FREQ=WEEKLY',
    'SUMMARY:Weekly',
    'END:VEVENT',
    'BEGIN:VEVENT',
    'UID:2',
    'DTSTART;VALUE=DATE:20260710',
    'DTEND;VALUE=DATE:20260711',
    'SUMMARY:Holiday',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  it('expands repeating events within the period', () => {
    const from = Date.parse('2026-07-05T00:00:00Z');
    const events = parseCalendar(ics, 'Work', from, Date.parse('2026-07-20T00:00:00Z'));
    expect(events.map(({ title, start, allDay }) => [title, start, allDay])).toEqual([
      ['Weekly', '2026-07-08T10:00:00.000Z', false],
      ['Weekly', '2026-07-15T10:00:00.000Z', false],
      ['Holiday', '2026-07-10', true],
    ]);
  });
});

describe('weather codes', () => {
  it('maps both providers to the same conditions', () => {
    expect([0, 2, 3, 45, 55, 63, 81, 75, 86, 95].map(conditionFromWmo)).toEqual([
      'clear',
      'partly-cloudy',
      'cloudy',
      'fog',
      'drizzle',
      'rain',
      'rain',
      'snow',
      'snow',
      'thunderstorm',
    ]);
    expect([211, 301, 501, 601, 741, 800, 801, 804].map(conditionFromOpenWeatherMap)).toEqual([
      'thunderstorm',
      'drizzle',
      'rain',
      'snow',
      'fog',
      'clear',
      'partly-cloudy',
      'cloudy',
    ]);
  });
});

describe('Docker discovery', () => {
  it('reads the container list through a socket proxy', async () => {
    const paths: string[] = [];
    const proxy = createServer((request, response) => {
      paths.push(`${request.method} ${request.url}`);
      const base = { Image: 'nginx:1', State: 'running', Ports: [] };
      response.end(
        JSON.stringify([
          { ...base, Id: 'a'.repeat(64), Names: ['/web'], Labels: {} },
          { ...base, Id: 'b'.repeat(64), Names: ['/hidden'], Labels: { 'atrium.ignore': 'true' } },
        ]),
      );
    }).listen(0, '127.0.0.1');
    await once(proxy, 'listening');
    const { port } = proxy.address() as AddressInfo;
    const containers = await new DockerDiscovery(`tcp://127.0.0.1:${port}`).list('nas.lan');
    proxy.close();
    expect(paths).toEqual(['GET /containers/json?all=true']);
    expect(containers.map(({ name }) => name)).toEqual(['web']);
  });
});

describe('Docker suggestions', () => {
  const container = {
    Id: 'abcdef1234567890',
    Names: ['/media-jellyfin-1'],
    Image: 'ghcr.io/jellyfin/jellyfin:10',
    State: 'running',
    Labels: { 'com.docker.compose.project': 'media' },
    Ports: [{ PrivatePort: 8096, PublicPort: 8096, Type: 'tcp' }],
  };
  it('derives a service from name, image and ports', () => {
    expect(suggestService(container, 'nas.lan')).toEqual({
      name: 'media-jellyfin-1',
      url: 'http://nas.lan:8096',
      icon: 'di:jellyfin',
      group: 'media',
      description: '',
    });
  });
  it('prefers labels', () => {
    const labels = { 'atrium.name': 'Jellyfin', 'atrium.url': 'https://tv.example.com' };
    expect(suggestService({ ...container, Labels: labels }, 'nas')).toMatchObject({
      name: 'Jellyfin',
      url: 'https://tv.example.com',
    });
  });
});
