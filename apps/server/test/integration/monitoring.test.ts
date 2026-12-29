import type { LiveEvent } from '@atrium/shared';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { failed, succeeded } from '../../src/checks/types.ts';
import type { NotificationMessage } from '../../src/notifications/types.ts';
import { type Client, startServer, type TestServer } from './harness.ts';

let server: TestServer;
let admin: Client;
let healthy = true;
let sent: (NotificationMessage & { config: Record<string, unknown> })[] = [];
let deliveryError: Error | undefined;
/** Checks wait for this, so a test can change things while one runs. */
let gate: Promise<void> | undefined;

const overrides = {
  runCheck: async () => {
    await gate;
    return healthy ? succeeded(20, 'HTTP 200') : failed('connection refused');
  },
  sendNotification: async (
    _type: string,
    config: Record<string, unknown>,
    message: NotificationMessage,
  ) => {
    if (deliveryError) throw deliveryError;
    sent.push({ ...message, config });
  },
};

/** Runs the check of a service a number of times and delivers what it caused. */
async function check(id: string, times = 1): Promise<void> {
  for (let i = 0; i < times; i += 1) await server.context.scheduler.checkNow(id);
  await server.context.dispatcher.flush();
}

async function addMonitoredService(): Promise<string> {
  const input = { name: 'Web', url: 'http://web.lan', check: { type: 'http' } };
  const { id } = await admin.must('POST', '/services', input);
  const ntfy = { name: 'Phone', type: 'ntfy', config: { topic: 'home', token: 'tk_1' } };
  const channel = await admin.must('POST', '/channels', ntfy);
  const rule = { name: 'All', channels: [channel.id], failureThreshold: 2, cooldownMinutes: 0 };
  await admin.must('POST', '/alert-rules', rule);
  return id;
}

beforeEach(async () => {
  healthy = true;
  sent = [];
  deliveryError = undefined;
  gate = undefined;
  server = await startServer({ overrides });
  admin = await server.setup();
});
afterEach(() => server.destroy());

describe('status', () => {
  it('follows the checks and keeps history', async () => {
    const id = await addMonitoredService();
    expect((await admin.get('/services')).body[0].status.state).toBe('pending');
    await check(id, 3);
    healthy = false;
    await check(id, 1);

    const { status } = (await admin.get('/services')).body[0];
    expect(status).toMatchObject({ state: 'down', message: 'connection refused' });
    expect(status.uptime).toEqual({ day: 0.75, week: 0.75, month: 0.75 });
    expect(status.recent.map((sample: any) => sample.ok)).toEqual([true, true, true, false]);

    for (const range of ['day', 'week', 'month']) {
      const history = (await admin.get(`/services/${id}/history?range=${range}`)).body;
      expect(history.buckets.at(-1)).toMatchObject({ total: 4, up: 3, latencyMs: 20 });
      expect(history.events).toMatchObject([{ state: 'down' }]);
    }
  });

  it('is pushed to the browser, but only for visible services', async () => {
    const id = await addMonitoredService();
    const events: LiveEvent[] = [];
    server.context.events.subscribe((event) => events.push(event));
    await check(id);
    expect(events).toContainEqual(
      expect.objectContaining({
        type: 'service',
        id,
        status: expect.objectContaining({ state: 'up' }),
      }),
    );
  });

  it('disappears when the check is turned off', async () => {
    const id = await addMonitoredService();
    await check(id);
    await admin.must('PATCH', `/services/${id}`, { check: { type: 'none' } });
    expect((await admin.get('/services')).body[0].status.state).toBe('none');
  });

  it('drops the result of a check that was changed while it ran', async () => {
    const id = await addMonitoredService();
    const { promise, resolve: open } = Promise.withResolvers<void>();
    gate = promise;
    const running = server.context.scheduler.checkNow(id);
    await admin.must('PATCH', `/services/${id}`, { url: 'http://other.lan' });
    open();
    await running;
    expect((await admin.get('/services')).body[0].status.lastCheckAt).toBeNull();
  });
});

describe('alerts', () => {
  it('sends an outage and a recovery with the opened secrets', async () => {
    const id = await addMonitoredService();
    healthy = false;
    await check(id, 4);
    healthy = true;
    await check(id, 2);
    expect(sent.map((message) => message.title)).toEqual(['Web is down', 'Web is back up']);
    expect(sent[0]).toMatchObject({
      event: 'down',
      message: 'The check failed: connection refused',
      service: { name: 'Web', url: 'http://web.lan' },
      config: { topic: 'home', token: 'tk_1' },
    });
    const log = (await admin.get('/notifications')).body;
    expect(log.map((entry: any) => entry.status)).toEqual(['sent', 'sent']);
  });

  it('are not repeated after a restart', async () => {
    const id = await addMonitoredService();
    healthy = false;
    await check(id, 2);
    expect(sent).toHaveLength(1);
    await server.stop();

    server = await startServer({ dataDir: server.dataDir, overrides });
    await server.context.start();
    await check(id, 3);
    expect(sent).toHaveLength(1);
    healthy = true;
    await check(id, 1);
    expect(sent.map((message) => message.event)).toEqual(['down', 'recovery']);
  });

  it('stay silent during maintenance', async () => {
    const id = await addMonitoredService();
    const hour = 3_600_000;
    const schedule = {
      type: 'once',
      start: new Date(Date.now() - hour).toISOString(),
      end: new Date(Date.now() + hour).toISOString(),
    };
    const window = await admin.must('POST', '/maintenance', { name: 'Update', schedule });
    expect((await admin.get('/maintenance')).body[0].active).toBe(true);
    healthy = false;
    await check(id, 5);
    const { status } = (await admin.get('/services')).body[0];
    expect(status.state).toBe('maintenance');
    expect(status.uptime.day).toBeNull();
    expect(sent).toHaveLength(0);

    await admin.must('DELETE', `/maintenance/${window.id}`);
    await check(id, 2);
    expect(sent.map((message) => message.event)).toEqual(['down']);
  });

  it('are retried when delivery fails, then marked as failed', async () => {
    const id = await addMonitoredService();
    healthy = false;
    deliveryError = new Error('HTTP 500');
    await check(id, 2);
    const latest = async () => (await admin.get('/notifications')).body[0];
    expect(await latest()).toMatchObject({ status: 'pending', error: 'HTTP 500' });

    const later = () => Date.now() + 3_600_000;
    await server.context.dispatcher.flush(later);
    expect(await latest()).toMatchObject({ status: 'failed' });
  });

  it('do not resend a message that was being sent when the server stopped', async () => {
    const id = await addMonitoredService();
    healthy = false;
    await server.context.scheduler.checkNow(id);
    await server.context.scheduler.checkNow(id);
    await server.context.dispatcher.flush();
    server.context.stores.notifications.update(1, { status: 'sending' });
    await server.stop();
    server = await startServer({ dataDir: server.dataDir, overrides });
    await server.context.start();
    await server.context.dispatcher.flush();
    expect(sent).toHaveLength(1);
    expect(server.context.stores.notifications.list(1)[0]).toMatchObject({ status: 'failed' });
  });
});

describe('channels', () => {
  it('mask secrets and keep them when they are not changed', async () => {
    await addMonitoredService();
    const [channel] = (await admin.get('/channels')).body;
    expect(channel.config).toMatchObject({ topic: 'home', token: '********' });
    const config = { ...channel.config, topic: 'office' };
    await admin.must('PATCH', `/channels/${channel.id}`, { config });
    const stored = server.context.stores.channels.get(channel.id);
    expect(stored && server.context.secrets.open(stored)).toMatchObject({
      topic: 'office',
      token: 'tk_1',
    });
  });

  it('validate their settings', async () => {
    const input = { name: 'X', type: 'discord', config: { webhookUrl: 'nope' } };
    const response = await admin.request('POST', '/channels', input);
    expect(response.status).toBe(400);
    expect(response.body.fields).toHaveProperty(['config.webhookUrl']);
  });
});
