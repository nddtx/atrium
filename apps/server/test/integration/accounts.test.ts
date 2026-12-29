import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { resetPassword } from '../../src/auth/reset-password.ts';
import { type Client, PASSWORD, startServer, type TestServer } from './harness.ts';

let server: TestServer;
let admin: Client;

beforeEach(async () => {
  server = await startServer();
  admin = await server.setup();
});
afterEach(() => server.destroy());

describe('setup', () => {
  it('creates the admin and a first page, and only works once', async () => {
    const bootstrap = await admin.bootstrap();
    expect(bootstrap.needsSetup).toBe(false);
    expect(bootstrap.user).toMatchObject({ username: 'admin', role: 'admin' });
    expect(bootstrap.pages.map((page) => page.id)).toEqual(['home']);

    const again = await server.client().request('POST', '/auth/setup', {
      username: 'intruder',
      password: PASSWORD,
    });
    expect(again.status).toBe(409);
  });

  it('rejects weak passwords with a message for the field', async () => {
    const fresh = await startServer();
    const response = await fresh
      .client()
      .request('POST', '/auth/setup', { username: 'admin', password: 'short' });
    expect(response.status).toBe(400);
    expect(response.body.fields.password).toContain('at least 10');
    await fresh.destroy();
  });
});

describe('sessions', () => {
  it('sets a protected cookie, marked Secure behind HTTPS', async () => {
    const login = (headers = {}) =>
      server
        .client()
        .request('POST', '/auth/login', { username: 'admin', password: PASSWORD }, headers);
    const cookie = String((await login()).headers['set-cookie']);
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Lax');
    expect(cookie).not.toContain('Secure');
    const secure = await login({ 'x-forwarded-proto': 'https' });
    expect(String(secure.headers['set-cookie'])).toContain('Secure');
  });

  it('ends on logout', async () => {
    await admin.must('POST', '/auth/logout');
    expect((await admin.get('/users')).status).toBe(401);
  });

  it('gives the same answer for unknown users and wrong passwords, then slows down', async () => {
    const visitor = server.client();
    const attempt = (username: string) =>
      visitor.request('POST', '/auth/login', { username, password: 'wrong password' });
    expect((await attempt('nobody')).body).toEqual((await attempt('admin')).body);
    for (let i = 0; i < 4; i += 1) await attempt('admin');
    const blocked = await visitor.login('admin');
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(0);
  });

  it('changes the own password and signs out other devices', async () => {
    const other = server.client();
    await other.login('admin');
    const wrong = { currentPassword: 'nope', newPassword: 'another long one' };
    expect((await admin.request('POST', '/auth/password', wrong)).status).toBe(400);
    await admin.must('POST', '/auth/password', { ...wrong, currentPassword: PASSWORD });
    expect((await admin.get('/users')).status).toBe(200);
    expect((await other.get('/users')).status).toBe(401);
    expect((await server.client().login('admin', 'another long one')).status).toBe(200);
  });
});

describe('CSRF protection', () => {
  it('needs the token of the session', async () => {
    const token = admin.csrf;
    admin.csrf = '';
    expect((await admin.request('POST', '/pages', { name: 'X' })).status).toBe(403);
    admin.csrf = 'x'.repeat(token.length);
    expect((await admin.request('POST', '/pages', { name: 'X' })).status).toBe(403);
    admin.csrf = token;
    expect((await admin.request('POST', '/pages', { name: 'X' })).status).toBe(200);
  });

  it('refuses requests from other sites, also without a session', async () => {
    const login = { username: 'admin', password: PASSWORD };
    const from = (headers: Record<string, string>) =>
      server.client().request('POST', '/auth/login', login, headers);
    expect((await from({ 'sec-fetch-site': 'cross-site' })).status).toBe(403);
    expect((await from({ origin: 'https://evil.example', host: 'atrium.lan' })).status).toBe(403);
    expect((await from({ origin: 'http://atrium.lan', host: 'atrium.lan' })).status).toBe(200);
  });
});

describe('roles', () => {
  /** One request per protected area, with the lowest role that may use it. */
  const matrix = [
    ['POST', '/pages', { name: 'New' }, 'editor'],
    ['PATCH', '/pages/home', { name: 'New' }, 'editor'],
    ['PUT', '/pages/home/layout', { widgets: [] }, 'editor'],
    ['PUT', '/pages/order', { ids: ['home'] }, 'editor'],
    ['POST', '/pages/home/widgets', { type: 'clock' }, 'editor'],
    ['PATCH', '/widgets/clock', { title: 'X' }, 'editor'],
    ['POST', '/widgets/clock/duplicate', undefined, 'editor'],
    ['DELETE', '/widgets/clock', undefined, 'editor'],
    ['POST', '/services', { name: 'S' }, 'editor'],
    ['POST', '/services/test', { url: 'http://x', check: { type: 'http' } }, 'editor'],
    ['POST', '/bookmark-groups', { name: 'B' }, 'editor'],
    ['GET', '/icons/search?q=', undefined, 'editor'],
    ['GET', '/docker/containers', undefined, 'editor'],
    ['GET', '/alert-rules', undefined, 'admin'],
    ['GET', '/maintenance', undefined, 'admin'],
    ['GET', '/channels', undefined, 'admin'],
    ['GET', '/notifications', undefined, 'admin'],
    ['GET', '/users', undefined, 'admin'],
    ['GET', '/audit', undefined, 'admin'],
    ['GET', '/settings', undefined, 'admin'],
    ['PATCH', '/settings', { general: { siteTitle: 'X' } }, 'admin'],
    ['GET', '/config/export', undefined, 'admin'],
    ['GET', '/config/status', undefined, 'admin'],
    ['POST', '/config/import', { yaml: '' }, 'admin'],
    ['GET', '/backups', undefined, 'admin'],
    ['POST', '/backups', undefined, 'admin'],
  ] as const;

  it('are enforced by the server for every area', async () => {
    const editor = await server.addUser(admin, 'eddy', 'editor');
    const viewer = await server.addUser(admin, 'vera', 'viewer');
    const visitor = server.client();
    for (const [method, url, body, role] of matrix) {
      const label = `${method} ${url}`;
      expect((await visitor.request(method, url, body)).status, `visitor ${label}`).toBe(401);
      expect((await viewer.request(method, url, body)).status, `viewer ${label}`).toBe(403);
      const asEditor = await editor.request(method, url, body);
      if (role === 'admin') expect(asEditor.status, `editor ${label}`).toBe(403);
      else expect(asEditor.status, `editor ${label}`).toBe(200);
    }
  });

  it('take effect at once', async () => {
    const editor = await server.addUser(admin, 'eddy', 'editor');
    const { body: users } = await admin.get('/users');
    const { id } = users.find((user: any) => user.username === 'eddy');
    await admin.must('PATCH', `/users/${id}`, { role: 'viewer' });
    expect((await editor.request('POST', '/pages', { name: 'X' })).status).toBe(403);
    await admin.must('PATCH', `/users/${id}`, { disabled: true });
    expect((await editor.bootstrap()).user).toBeNull();
    expect((await editor.login('eddy')).status).toBe(401);
  });

  it('keep the last admin in place', async () => {
    const { body: users } = await admin.get('/users');
    const url = `/users/${users[0].id}`;
    expect((await admin.request('DELETE', url)).status).toBe(409);
    expect((await admin.request('PATCH', url, { role: 'viewer' })).status).toBe(409);
    expect((await admin.request('PATCH', url, { disabled: true })).status).toBe(409);
  });
});

describe('page visibility', () => {
  it('hides pages, and the services and bookmarks that only appear on them', async () => {
    const service = await admin.must('POST', '/services', {
      name: 'Secret',
      url: 'http://10.0.0.5',
      check: { type: 'http' },
    });
    const links = [{ name: 'Wiki', url: 'https://wiki.lan' }];
    const group = await admin.must('POST', '/bookmark-groups', { name: 'Work', links });
    await admin.must('DELETE', '/widgets/services');
    const page = await admin.must('POST', '/pages', { name: 'Private', visibility: 'private' });
    const cards = [
      { type: 'service', config: { serviceId: service.id } },
      { type: 'bookmarks', config: { groupId: group.id } },
    ];
    for (const card of cards) await admin.must('POST', `/pages/${page.id}/widgets`, card);

    const viewer = await server.addUser(admin, 'vera', 'viewer');
    const visitor = server.client();
    const visible = async (client: Client) => ({
      page: (await client.get(`/pages/${page.id}`)).status,
      services: (await client.get('/services')).body.length,
      history: (await client.get(`/services/${service.id}/history`)).status,
      bookmarks: (await client.get('/bookmark-groups')).body.length,
    });
    const nothing = { page: 404, services: 0, history: 404, bookmarks: 0 };
    const everything = { page: 200, services: 1, history: 200, bookmarks: 1 };

    expect(await visible(viewer)).toEqual(nothing);
    expect((await viewer.bootstrap()).pages.map((entry) => entry.id)).toEqual(['home']);

    await admin.must('PATCH', `/pages/${page.id}`, { allowedUsers: ['vera'] });
    expect(await visible(viewer)).toEqual(everything);
    expect(await visible(visitor)).toEqual(nothing);

    await admin.must('PATCH', `/pages/${page.id}`, { visibility: 'public' });
    expect(await visible(visitor)).toEqual(everything);

    const seen = (await visitor.get('/services')).body[0];
    expect(seen.check).toBeUndefined();
    expect(seen.status.message).toBeNull();
  });
});

describe('the command for a forgotten password', () => {
  it('sets a new password, enables the account and ends its sessions', async () => {
    const user = await server.addUser(admin, 'ann', 'viewer');
    const { body: users } = await admin.get('/users');
    const { id } = users.find((entry: any) => entry.username === 'ann');
    await admin.must('PATCH', `/users/${id}`, { disabled: true });

    const password = await resetPassword(server.context.stores, ' Ann ');
    expect((await user.get('/bootstrap')).body.user).toBeNull();
    expect((await user.login('ann')).status).toBe(401);
    expect((await user.login('ann', password ?? '')).status).toBe(200);
    expect((await admin.get('/audit')).text).not.toContain(password);
  });

  it('does nothing for an unknown user', async () => {
    expect(await resetPassword(server.context.stores, 'nobody')).toBeNull();
  });
});

describe('audit log', () => {
  it('records administrative actions without secrets', async () => {
    await admin.must('POST', '/users', { username: 'ann', role: 'viewer', password: PASSWORD });
    const { body, text } = await admin.get('/audit');
    const actions = body.map((entry: any) => `${entry.username} ${entry.action} ${entry.target}`);
    expect(actions).toContain('admin user.create ann');
    expect(actions).toContain('admin setup.complete admin');
    expect(text).not.toContain(PASSWORD);
  });
});
