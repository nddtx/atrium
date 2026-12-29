import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { type Client, PASSWORD, startServer, type TestServer } from './harness.ts';

let server: TestServer;
let admin: Client;

const configPath = (target: TestServer) => path.join(target.dataDir, 'config.yaml');

/** Writes config.yaml and loads it, without waiting for the file watcher. */
async function writeConfig(target: TestServer, yaml: string): Promise<void> {
  writeFileSync(configPath(target), yaml);
  await target.context.configFile.check(true);
}

/** Creates one of everything through the same API calls that the UI makes. */
async function buildThroughUi(client: Client): Promise<void> {
  const service = await client.must('POST', '/services', {
    name: 'Router',
    url: 'http://192.168.1.1',
    icon: 'lucide:router',
    group: 'Network',
    tags: ['core'],
    check: { type: 'http', keyword: 'costs ${PRICE}' },
  });
  await client.must('POST', '/bookmark-groups', {
    name: 'Reading',
    links: [{ name: 'News', url: 'https://news.example', favorite: true }],
  });
  const page = await client.must('POST', '/pages', { name: 'Lab', visibility: 'public' });
  await client.must('POST', `/pages/${page.id}/widgets`, {
    type: 'service',
    config: { serviceId: service.id },
    placement: { x: 3, y: 1, w: 4, h: 2 },
  });
  const channel = await client.must('POST', '/channels', {
    name: 'Phone',
    type: 'ntfy',
    config: { topic: 'home', token: 'tk_1' },
  });
  await client.must('POST', '/alert-rules', {
    name: 'Core',
    services: [service.id],
    channels: [channel.id],
  });
  const schedule = { type: 'weekly', days: ['sun'], startTime: '02:00', durationMinutes: 60 };
  await client.must('POST', '/maintenance', { name: 'Updates', schedule });
  await client.must('POST', '/users', { username: 'vera', role: 'viewer', password: PASSWORD });
  await client.must('PATCH', '/settings', {
    general: { siteTitle: 'Home Lab' },
    appearance: { accent: '#aa3300' },
  });
}

beforeEach(async () => {
  server = await startServer();
  admin = await server.setup();
});
afterEach(() => server.destroy());

describe('config.yaml and the UI', () => {
  it('produce the same configuration', async () => {
    await buildThroughUi(admin);
    const exported = (await admin.get('/config/export?secrets=true')).text;
    expect(exported).toContain('siteTitle: Home Lab');
    expect(exported).toContain('token: tk_1');

    const second = await startServer();
    await writeConfig(second, exported);
    expect(second.context.configFile.status.errors).toEqual([]);
    const secondAdmin = await second.setup();
    expect((await secondAdmin.get('/config/export?secrets=true')).text).toBe(exported);

    // The same data also reaches the browser, apart from the owner of each item.
    const strip = (value: unknown) => JSON.stringify(value).replaceAll('"file"', '"ui"');
    for (const url of [
      '/pages/lab',
      '/services',
      '/bookmark-groups',
      '/channels',
      '/alert-rules',
    ]) {
      expect(strip((await secondAdmin.get(url)).body), url).toBe(
        strip((await admin.get(url)).body),
      );
    }
    await second.destroy();
  });

  it('leaves secrets and password hashes out of a normal export', async () => {
    await buildThroughUi(admin);
    const { text } = await admin.get('/config/export');
    expect(text).not.toContain('tk_1');
    expect(text).not.toContain('argon2');
  });
});

describe('config.yaml', () => {
  const basic = `
settings:
  general: { siteTitle: From File }
services:
  - { id: nas, name: NAS, url: "http://nas.lan" }
pages:
  - id: main
    name: Main
    widgets:
      - { id: main-clock, type: clock, x: 0, y: 0, w: 3, h: 2 }
`;

  it('makes its items read-only and leaves UI items alone', async () => {
    const mine = await admin.must('POST', '/services', { name: 'Mine' });
    await writeConfig(server, basic);

    const { general, pages } = await admin.bootstrap();
    expect(general.siteTitle).toBe('From File');
    expect(pages.map((page) => [page.id, page.source])).toEqual([
      ['main', 'file'],
      ['home', 'ui'],
    ]);
    const settings = await admin.must('GET', '/settings');
    expect(settings.managedKeys).toEqual(['general.siteTitle']);

    const locked = [
      ['PATCH', '/settings', { general: { siteTitle: 'X' } }],
      ['PATCH', '/services/nas', { name: 'X' }],
      ['DELETE', '/services/nas', undefined],
      ['PATCH', '/pages/main', { name: 'X' }],
      ['PUT', '/pages/main/layout', { widgets: [] }],
      ['POST', '/pages/main/widgets', { type: 'clock' }],
      ['PATCH', '/widgets/main-clock', { title: 'X' }],
      ['DELETE', '/widgets/main-clock', undefined],
    ] as const;
    for (const [method, url, body] of locked) {
      expect((await admin.request(method, url, body)).status, `${method} ${url}`).toBe(409);
    }
    await admin.must('PATCH', `/services/${mine.id}`, { name: 'Still mine' });
    await admin.must('PATCH', '/settings', { general: { weekStart: 'sunday' } });
  });

  it('applies changes, and brings back the UI value when a setting leaves the file', async () => {
    await admin.must('PATCH', '/settings', { general: { siteTitle: 'From UI' } });
    await writeConfig(server, basic);
    await writeConfig(server, 'services:\n  - { id: nas, name: Storage }\n');
    expect((await admin.bootstrap()).general.siteTitle).toBe('From UI');
    expect((await admin.bootstrap()).pages.map((page) => page.id)).toEqual(['home']);
    expect((await admin.get('/services')).body).toMatchObject([{ id: 'nas', name: 'Storage' }]);
  });

  it('keeps the last good version when the file has errors or disappears', async () => {
    await writeConfig(server, basic);
    await writeConfig(server, 'services:\n  - { id: nas }\n');
    const status = await admin.must('GET', '/config/status');
    expect(status.errors[0]).toMatch(/^Line 2: services\.0\.name/);
    expect((await admin.get('/services')).body[0].name).toBe('NAS');

    expect((await admin.request('POST', '/config/detach')).status).toBe(409);
    rmSync(configPath(server));
    await admin.must('POST', '/config/detach');
    expect((await admin.get('/services')).body[0]).toMatchObject({ name: 'NAS', source: 'ui' });
    expect((await admin.bootstrap()).general.siteTitle).toBe('From File');
    await admin.must('PATCH', '/services/nas', { name: 'Mine now' });
  });

  it('keeps the history of a service when the file is loaded again', async () => {
    await writeConfig(
      server,
      'services:\n  - { id: a, name: A, check: { type: http, url: "http://a.lan" } }\n',
    );
    await server.context.scheduler.checkNow('a');
    await writeConfig(
      server,
      'services:\n  - { id: a, name: Renamed, check: { type: http, url: "http://a.lan" } }\n',
    );
    expect((await admin.get('/services')).body[0].status.state).toBe('up');
  });

  it('reads secrets from the environment', async () => {
    process.env.TEST_NTFY_TOKEN = 'tk_env';
    const config = '{ topic: home, token: "${TEST_NTFY_TOKEN}" }';
    await writeConfig(server, `channels:\n  - { id: n, name: N, type: ntfy, config: ${config} }\n`);
    delete process.env.TEST_NTFY_TOKEN;
    const channel = server.context.stores.channels.get('n');
    expect(channel && server.context.secrets.open(channel).token).toBe('tk_env');
  });

  it('refuses to lock out the last admin', async () => {
    await writeConfig(server, 'users:\n  - { username: admin, role: viewer }\n');
    expect((await admin.must('GET', '/config/status')).errors[0]).toContain('no admin');
    expect((await admin.bootstrap()).user?.role).toBe('admin');
  });
});

describe('import', () => {
  it('can be previewed, merged and used to replace everything', async () => {
    await admin.must('POST', '/services', { name: 'Old' });
    const yaml = 'services:\n  - { id: new, name: New }\nusers:\n  - { username: ann }\n';
    const run = (options: object) => admin.must('POST', '/config/import', { yaml, ...options });
    const names = async () => (await admin.get('/services')).body.map((entry: any) => entry.id);

    const preview = await run({ mode: 'replace', dryRun: true });
    expect(preview).toMatchObject({
      applied: false,
      counts: { services: { created: 1, removed: 1 } },
    });
    expect(preview.warnings.join()).toContain('"ann" needs a password');
    expect(await names()).toEqual(['old']);

    await run({ mode: 'merge' });
    expect(await names()).toEqual(['old', 'new']);
    await run({ mode: 'replace' });
    expect(await names()).toEqual(['new']);
    expect((await admin.bootstrap()).pages).toEqual([]);
    expect((await server.client().login('ann')).status).toBe(401);
  });

  it('keeps stored secrets that the file does not contain', async () => {
    await buildThroughUi(admin);
    const yaml = (await admin.get('/config/export')).text;
    const summary = await admin.must('POST', '/config/import', { yaml, mode: 'replace' });
    expect(summary.counts.channels).toEqual({ created: 0, updated: 0, removed: 0 });
    const channel = server.context.stores.channels.get('phone');
    expect(channel && server.context.secrets.open(channel).token).toBe('tk_1');
  });

  it('explains what is wrong', async () => {
    const response = await admin.request('POST', '/config/import', { yaml: 'pages: 5' });
    expect(response.status).toBe(400);
    expect(response.body.error).toContain('Line 1: pages');
  });
});

describe('backups', () => {
  it('restore the data, and sign everyone out', async () => {
    await buildThroughUi(admin);
    const { name } = await admin.must('POST', '/backups');
    await admin.must('DELETE', '/services/router');
    await admin.must('POST', '/pages', { name: 'Later' });

    await admin.must('POST', `/backups/${name}/restore`);
    expect((await admin.get('/backups')).status).toBe(401);
    await admin.login('admin');
    expect((await admin.get('/services')).body.map((entry: any) => entry.id)).toEqual(['router']);
    expect((await admin.bootstrap()).pages.map((page) => page.id)).toEqual(['home', 'lab']);
    const channel = server.context.stores.channels.get('phone');
    expect(channel && server.context.secrets.open(channel).token).toBe('tk_1');
    const kinds = (await admin.get('/backups')).body.map((backup: any) => backup.kind).sort();
    expect(kinds).toEqual(['before-restore', 'manual']);
  });

  it('refuse other files and unsafe names', async () => {
    const boundary = 'x';
    const body = `--x\r\nContent-Disposition: form-data; name="file"; filename="a.tar.gz"\r\n\r\nnot an archive\r\n--x--\r\n`;
    const upload = await admin.request('POST', '/backups/upload', Buffer.from(body), {
      'content-type': `multipart/form-data; boundary=${boundary}`,
    });
    expect(upload.status).toBe(400);
    expect(upload.body.error).toContain('not an Atrium backup');
    expect((await admin.get('/backups/..%2fatrium.db/download')).status).toBe(404);
    expect((await admin.get('/backups/secret.key/download')).status).toBe(404);
  });

  it('are made on schedule, and old ones are removed', async () => {
    await admin.must('PATCH', '/settings', {
      backup: { time: '00:00', keep: 2 },
      general: { timeZone: 'UTC' },
    });
    const day = 86_400_000;
    for (const offset of [0, 0, day, 2 * day]) {
      await server.context.housekeeping.run(Date.now() + offset);
    }
    const backups = (await admin.get('/backups')).body;
    expect(backups.map((backup: any) => backup.kind)).toEqual(['scheduled', 'scheduled']);
  });

  it('do not contain the encryption key', async () => {
    const { list } = await import('tar');
    const { name } = await admin.must('POST', '/backups');
    const entries: string[] = [];
    const file = path.join(server.dataDir, 'backups', name);
    await list({ file, onReadEntry: (entry) => void entries.push(String(entry.path)) });
    expect(entries.join()).toContain('atrium.db');
    expect(entries.join()).not.toContain('secret.key');
    expect(readFileSync(path.join(server.dataDir, 'secret.key'), 'utf8').length).toBeGreaterThan(
      40,
    );
  });
});
