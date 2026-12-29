import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { defaultWebhookTemplate } from '@atrium/shared';
import { SMTPServer } from 'smtp-server';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { sendNotification } from '../../src/notifications/send.ts';
import type { NotificationMessage } from '../../src/notifications/types.ts';
import { startServer } from './harness.ts';

const message: NotificationMessage = {
  event: 'down',
  title: 'Web is down',
  message: 'The check failed: "timeout"',
  time: '2026-07-01T10:00:00.000Z',
  service: { id: 'web', name: 'Web', url: 'https://web.lan', group: 'Main' },
};

let server: Server;
let base: string;
let requests: { path: string; headers: Record<string, unknown>; body: any }[] = [];

beforeAll(async () => {
  server = createServer(async (request, response) => {
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(chunk);
    const body = JSON.parse(Buffer.concat(chunks).toString());
    requests.push({ path: request.url ?? '', headers: request.headers, body });
    if (request.url === '/fail') return response.writeHead(403).end('{"error":"forbidden"}');
    response.end('{}');
  }).listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => server.close());
beforeEach(() => {
  requests = [];
});

describe('ntfy', () => {
  it('publishes with token, priority and link', async () => {
    const config = { serverUrl: base, topic: 'home', token: 'tk_1', priority: '5' };
    await sendNotification('ntfy', config, message);
    expect(requests[0]?.headers.authorization).toBe('Bearer tk_1');
    expect(requests[0]?.body).toMatchObject({
      topic: 'home',
      title: 'Web is down',
      priority: 5,
      click: 'https://web.lan',
    });
  });
});

describe('Discord', () => {
  it('posts an embed and mentions only for outages', async () => {
    const config = { webhookUrl: `${base}/hook`, mention: '@here' };
    await sendNotification('discord', config, message);
    await sendNotification('discord', config, { ...message, event: 'recovery' });
    expect(requests[0]?.body).toMatchObject({
      username: 'Atrium',
      content: '@here',
      embeds: [{ title: 'Web is down', url: 'https://web.lan' }],
    });
    expect(requests[1]?.body.content).toBeUndefined();
  });
});

describe('webhook', () => {
  it('fills the template, also with quotes in the text', async () => {
    const config = { url: `${base}/hook`, headers: 'X-Key: abc', template: defaultWebhookTemplate };
    await sendNotification('webhook', config, message);
    expect(requests[0]?.headers['x-key']).toBe('abc');
    expect(requests[0]?.body).toEqual({
      event: 'down',
      service: 'Web',
      title: 'Web is down',
      message: 'The check failed: "timeout"',
      time: message.time,
    });
  });
  it('explains a broken template and an error answer', async () => {
    const broken = { url: `${base}/hook`, template: '{"a": {{ message }} }' };
    await expect(sendNotification('webhook', broken, message)).rejects.toThrow('valid JSON');
    await expect(sendNotification('webhook', { url: `${base}/fail` }, message)).rejects.toThrow(
      'HTTP 403: {"error":"forbidden"}',
    );
  });
});

describe('email', () => {
  it('delivers through SMTP with a login', async () => {
    let mail = '';
    let login = '';
    const smtp = new SMTPServer({
      authOptional: false,
      allowInsecureAuth: true,
      disabledCommands: ['STARTTLS'],
      onAuth(auth, _session, callback) {
        login = `${auth.username}:${auth.password}`;
        callback(null, { user: auth.username });
      },
      onData(stream, _session, callback) {
        stream.on('data', (chunk) => {
          mail += chunk;
        });
        stream.on('end', () => callback());
      },
    });
    await new Promise<void>((resolve) => smtp.listen(0, '127.0.0.1', resolve));
    const config = {
      host: '127.0.0.1',
      port: (smtp.server.address() as AddressInfo).port,
      security: 'none',
      username: 'me',
      password: 'pw',
      from: 'Atrium <atrium@example.com>',
      to: 'a@example.com, b@example.com',
    };
    await sendNotification('email', config, message);
    expect(login).toBe('me:pw');
    expect(mail).toContain('Subject: Web is down');
    expect(mail).toContain('To: a@example.com, b@example.com');

    // A server without STARTTLS must be refused when encryption is required.
    const strict = { ...config, security: 'starttls' };
    await expect(sendNotification('email', strict, message)).rejects.toThrow();
    await new Promise<void>((resolve) => smtp.close(() => resolve()));
  });
});

describe('Telegram', () => {
  it('names the field that is missing', async () => {
    await expect(sendNotification('telegram', { chatId: '1' }, message)).rejects.toThrow(
      '"Bot token" is missing',
    );
  });
});

describe('test button', () => {
  it('sends with unsaved settings and reports the reason of a failure', async () => {
    const atrium = await startServer();
    const admin = await atrium.setup();
    const config = { serverUrl: base, topic: 'home' };
    await admin.must('POST', '/channels/test', { type: 'ntfy', config });
    expect(requests[0]?.body.title).toBe('Test from Atrium');
    const failing = { type: 'webhook', config: { url: `${base}/fail` } };
    const response = await admin.request('POST', '/channels/test', failing);
    expect(response.status).toBe(502);
    expect(response.body.error).toContain('HTTP 403');
    await atrium.destroy();
  });
});
