import type { AddressInfo } from 'node:net';
import type { LiveEvent } from '@atrium/shared';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { failed } from '../../src/checks/types.ts';
import { type Client, startServer, type TestServer } from './harness.ts';

let server: TestServer;
let admin: Client;
let streams: AbortController[] = [];

beforeEach(async () => {
  streams = [];
  server = await startServer({
    overrides: { runCheck: async () => failed('no route to 10.0.0.5') },
  });
  admin = await server.setup();
  await server.app.listen({ port: 0, host: '127.0.0.1' });
});
afterEach(async () => {
  for (const stream of streams) stream.abort();
  await server.destroy();
});

/** Opens the event stream like a browser does, and collects what arrives. */
async function listen(client: Client) {
  const { port } = server.app.server.address() as AddressInfo;
  const controller = new AbortController();
  streams.push(controller);
  const response = await fetch(`http://127.0.0.1:${port}/api/events`, {
    headers: { cookie: client.cookie },
    signal: controller.signal,
  });
  const events: LiveEvent[] = [];
  const state = { events, ended: false, type: response.headers.get('content-type') };
  void (async () => {
    let text = '';
    for await (const chunk of (response.body as any).pipeThrough(new TextDecoderStream())) {
      text += chunk;
      const messages = text.split('\n\n');
      text = messages.pop() ?? '';
      for (const line of messages)
        if (line.startsWith('data: ')) events.push(JSON.parse(line.slice(6)));
    }
    state.ended = true;
  })().catch(() => {});
  return state;
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 100));

describe('the event stream', () => {
  it('only sends what each visitor may see', async () => {
    const editor = await server.addUser(admin, 'erin', 'editor');
    const viewer = await server.addUser(admin, 'vic', 'viewer');
    const check = { type: 'http', url: 'http://10.0.0.5' };
    const shown = await admin.must('POST', '/services', { name: 'Shown', check });
    const hidden = await admin.must('POST', '/services', { name: 'Hidden', check });
    const page = await admin.must('POST', '/pages', { name: 'Members' });
    const config = { serviceId: shown.id };
    await admin.must('PATCH', '/pages/home', { visibility: 'private' });
    await admin.must('POST', `/pages/${page.id}/widgets`, { type: 'service', config });

    const [forEditor, forViewer, forVisitor] = await Promise.all([
      listen(editor),
      listen(viewer),
      listen(server.client()),
    ]);
    expect(forViewer.type).toBe('text/event-stream');
    await server.context.scheduler.checkNow(shown.id);
    await server.context.scheduler.checkNow(hidden.id);
    await admin.must('PATCH', '/settings', { general: { weekStart: 'sunday' } });
    await settle();

    const services = ({ events }: { events: LiveEvent[] }) =>
      events.filter((event) => event.type === 'service');
    expect(services(forEditor).map(({ id }) => id)).toEqual([shown.id, hidden.id]);
    expect(services(forEditor)[0]?.status.message).toBe('no route to 10.0.0.5');
    expect(services(forViewer).map(({ id }) => id)).toEqual([shown.id]);
    expect(services(forViewer)[0]?.status).toMatchObject({ state: 'down', message: null });
    expect(services(forVisitor)).toEqual([]);

    // Everyone reloads the public settings, but only admins hear about the settings page.
    expect(forVisitor.events).toContainEqual({ type: 'changed', areas: ['bootstrap'] });
    expect(JSON.stringify(forViewer.events)).not.toContain('"settings"');
  });

  it('starts with a revision, so the browser notices what it missed', async () => {
    const loaded = await admin.bootstrap();
    const upToDate = await listen(admin);
    await admin.must('POST', '/services', { name: 'Web' });
    const late = await listen(admin);
    await settle();
    expect(upToDate.events[0]).toEqual({ type: 'hello', revision: loaded.revision });
    expect(late.events[0]).not.toEqual({ type: 'hello', revision: loaded.revision });
  });

  it('ends when the account is disabled', async () => {
    const viewer = await server.addUser(admin, 'vic', 'viewer');
    const stream = await listen(viewer);
    const { body: users } = await admin.get('/users');
    const { id } = users.find((user: { username: string }) => user.username === 'vic');
    await admin.must('PATCH', `/users/${id}`, { disabled: true });
    await settle();
    expect(stream.ended).toBe(true);
  });
});

describe('data of a card', () => {
  it('hides the reason of a failure from viewers, because it can name internal hosts', async () => {
    const viewer = await server.addUser(admin, 'vic', 'viewer');
    const config = { url: 'http://127.0.0.1:1/secret-path' };
    const { id } = await admin.must('POST', '/pages/home/widgets', { type: 'custom-api', config });
    const forAdmin = await admin.get(`/widgets/${id}/data`);
    expect(forAdmin.status).toBe(502);
    expect(forAdmin.text).toContain('127.0.0.1');
    const forViewer = await viewer.get(`/widgets/${id}/data`);
    expect(forViewer.status).toBe(502);
    expect(forViewer.text).not.toContain('127.0.0.1');
  });
});
