import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { SECRET_MASK } from '@atrium/shared';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { type Client, startServer, type TestServer } from './harness.ts';

let server: TestServer;
let admin: Client;

beforeEach(async () => {
  server = await startServer();
  admin = await server.setup();
});
afterEach(() => server.destroy());

describe('pages and cards', () => {
  it('adds, moves, changes, duplicates and deletes cards', async () => {
    const page = await admin.must('POST', '/pages', { name: 'Lab' });
    const card = await admin.must('POST', `/pages/${page.id}/widgets`, { type: 'clock' });
    const copy = await admin.must('POST', `/widgets/${card.id}/duplicate`);
    const layout = [
      { id: card.id, x: 6, y: 2, w: 4, h: 3 },
      { id: 'does-not-exist', x: 0, y: 0, w: 1, h: 1 },
    ];
    await admin.must('PUT', `/pages/${page.id}/layout`, { widgets: layout });
    const config = { timeZone: 'Asia/Tokyo', showSeconds: true };
    await admin.must('PATCH', `/widgets/${card.id}`, { title: 'Tokyo', config });

    const { widgets } = await admin.must('GET', `/pages/${page.id}`);
    expect(widgets).toHaveLength(2);
    expect(widgets.find((widget: any) => widget.id === card.id)).toMatchObject({
      title: 'Tokyo',
      x: 6,
      w: 4,
      config: { ...config, showDate: true },
    });
    await admin.must('DELETE', `/widgets/${copy.id}`);
    expect((await admin.must('GET', `/pages/${page.id}`)).widgets).toHaveLength(1);
  });

  it('reports invalid card settings per field', async () => {
    const response = await admin.request('POST', '/pages/home/widgets', {
      type: 'rss',
      config: { url: 'nope' },
    });
    expect(response.status).toBe(400);
    expect(Object.keys(response.body.fields)).toEqual(['config.url']);
    const unknown = await admin.request('POST', '/pages/home/widgets', { type: 'nope' });
    expect(unknown.status).toBe(400);
  });

  it('orders pages', async () => {
    await admin.must('POST', '/pages', { name: 'B' });
    await admin.must('PUT', '/pages/order', { ids: ['b', 'home'] });
    expect((await admin.bootstrap()).pages.map((page) => page.id)).toEqual(['b', 'home']);
  });
});

describe('custom API card', () => {
  it('formats values on the server and protects the headers', async () => {
    const api = createServer((request, response) => {
      const allowed = request.headers.authorization === 'Bearer s3cret';
      response.statusCode = allowed ? 200 : 401;
      response.end(JSON.stringify({ queue: { size: 1234 }, internal: 'not for visitors' }));
    }).listen(0, '127.0.0.1');
    await new Promise((resolve) => api.once('listening', resolve));
    const url = `http://127.0.0.1:${(api.address() as AddressInfo).port}/`;

    const config = {
      url,
      headers: 'Authorization: Bearer s3cret',
      rows: [{ label: 'Queue', template: '{{ queue.size | number }} items' }],
    };
    const { id } = await admin.must('POST', '/pages/home/widgets', { type: 'custom-api', config });
    const viewer = await server.addUser(admin, 'vera', 'viewer');
    const data = await viewer.get(`/widgets/${id}/data`);
    expect(data.body).toEqual({ rows: [{ label: 'Queue', value: '1,234 items' }] });

    const cardFor = async (client: Client) =>
      (await client.must('GET', '/pages/home')).widgets.find((widget: any) => widget.id === id);
    expect((await cardFor(viewer)).config).toEqual({ link: '' });
    expect((await cardFor(admin)).config.headers).toBe(SECRET_MASK);
    const database = path.join(server.dataDir, 'atrium.db');
    server.context.stores.meta.set('flush', '1');
    expect(readFileSync(database).includes('s3cret')).toBe(false);
    expect(readFileSync(`${database}-wal`).includes('s3cret')).toBe(false);

    // The stored secret must not follow the card to another address.
    const moved = { ...config, url: 'http://attacker.example/', headers: SECRET_MASK };
    const response = await admin.request('PATCH', `/widgets/${id}`, { config: moved });
    expect(response.status).toBe(400);
    expect(response.body.fields['config.headers']).toContain('address changed');
    const { headers: _, ...withoutHeaders } = moved;
    await admin.must('PATCH', `/widgets/${id}`, { config: withoutHeaders });
    expect((await cardFor(admin)).config.headers).toBeUndefined();
    api.close();
  });
});

describe('icons', () => {
  it('serves packaged icons to everyone', async () => {
    const icon = await server.client().get('/icons/lucide/house');
    expect(icon.status).toBe(200);
    expect(icon.headers['content-type']).toBe('image/svg+xml');
    expect(icon.headers['content-security-policy']).toContain('sandbox');
    expect((await server.client().get('/icons/si/github')).status).toBe(200);
    expect((await server.client().get('/icons/lucide/..%2f..%2fpackage')).status).toBe(404);
    expect((await server.client().get('/icons/upload/nope.svg')).status).toBe(404);
  });

  it('stores uploads and rejects files that are not images', async () => {
    const upload = (name: string, content: string) => {
      const boundary = 'x-boundary';
      const body = `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${name}"\r\nContent-Type: application/octet-stream\r\n\r\n${content}\r\n--${boundary}--\r\n`;
      return admin.request('POST', '/icons/upload', Buffer.from(body), {
        'content-type': `multipart/form-data; boundary=${boundary}`,
      });
    };
    const { body } = await upload('My Logo.svg', '<svg xmlns="http://www.w3.org/2000/svg"/>');
    expect(body.icon).toMatch(/^upload:my-logo-[0-9a-f]{10}\.svg$/);
    const file = body.icon.slice('upload:'.length);
    expect(existsSync(path.join(server.dataDir, 'uploads', file))).toBe(true);
    expect((await server.client().get(`/icons/upload/${file}`)).status).toBe(200);
    expect((await upload('page.svg', '<html></html>')).status).toBe(400);
  });
});

describe('settings', () => {
  it('saves partial changes and serves clean custom CSS', async () => {
    const appearance = { accent: '#AA3300', customCss: '@import "x"; .card{color:red}' };
    await admin.must('PATCH', '/settings', { appearance });
    const { values } = await admin.must('GET', '/settings');
    expect(values.appearance).toMatchObject({ accent: '#aa3300', theme: 'system' });
    expect((await admin.bootstrap()).customCssVersion).toMatch(/^[0-9a-f]{12}$/);
    const css = await server.client().get('/appearance/custom.css');
    expect(css.text.trim()).toBe('.card{color:red}');
    const invalid = await admin.request('PATCH', '/settings', { appearance: { accent: 'red' } });
    expect(invalid.status).toBe(400);
  });
});

describe('HTTP basics', () => {
  it('reports health, answers unknown routes with JSON, and sets security headers', async () => {
    const health = await server.client().get('/health');
    expect(health.body).toEqual({ status: 'ok' });
    expect(health.headers['content-security-policy']).toContain("default-src 'self'");
    expect(health.headers['x-content-type-options']).toBe('nosniff');
    expect((await admin.get('/nope')).status).toBe(404);
  });
});
