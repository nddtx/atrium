import {
  type AlertRuleView,
  alertRuleInputSchema,
  type ChannelType,
  type ChannelView,
  channelInputSchema,
  getChannelDefinition,
  type MaintenanceView,
  maintenanceInputSchema,
  type NotificationView,
  uniqueId,
} from '@atrium/shared';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { isScheduleActive } from '../alerts/maintenance.ts';
import { requirePermission } from '../auth/guards.ts';
import type { AppContext } from '../context.ts';
import { assertEditable, errorMessage, HttpError, notFound, parseInput } from '../lib/errors.ts';
import type { StoredConfig } from '../lib/secret-config.ts';
import { sendNotification } from '../notifications/send.ts';

const testChannelSchema = z.strictObject({
  /** The saved channel whose secrets fill the masked fields. */
  id: z.string().optional(),
  type: z.string(),
  config: z.record(z.string(), z.unknown()),
});

type Params = { Params: { id: string } };

export function registerAlertRoutes(app: FastifyInstance, context: AppContext): void {
  const { secrets, settings, stores } = context;
  const admin = { preHandler: requirePermission('alerts.manage') };

  function getEditable<T extends { source: 'ui' | 'file' }>(
    store: { get(id: string): T | undefined },
    id: string,
    what: string,
  ): T {
    const item = store.get(id);
    if (!item) throw notFound(what);
    assertEditable(item);
    return item;
  }

  // Alert rules

  app.get(
    '/alert-rules',
    admin,
    async (): Promise<AlertRuleView[]> =>
      stores.alertRules.list().map(({ position: _, ...rule }) => rule),
  );

  app.post('/alert-rules', admin, async (request) => {
    const input = parseInput(alertRuleInputSchema, request.body);
    const id = uniqueId(input.name, 'alert', stores.alertRules.has);
    stores.alertRules.insert({ id, ...input });
    context.audit(request, 'alert-rule.create', id);
    context.changed('alerts');
    return { id };
  });

  app.patch<Params>('/alert-rules/:id', admin, async (request) => {
    const rule = getEditable(stores.alertRules, request.params.id, 'Alert rule');
    const { id, position: _position, source: _source, ...current } = rule;
    const body = request.body as object;
    stores.alertRules.update(id, parseInput(alertRuleInputSchema, { ...current, ...body }));
    context.audit(request, 'alert-rule.update', id);
    context.changed('alerts');
    return { id };
  });

  app.delete<Params>('/alert-rules/:id', admin, async (request) => {
    const { id } = getEditable(stores.alertRules, request.params.id, 'Alert rule');
    stores.alertRules.remove(id);
    context.audit(request, 'alert-rule.delete', id);
    context.changed('alerts');
    return { ok: true };
  });

  // Maintenance windows

  app.get('/maintenance', admin, async (): Promise<MaintenanceView[]> => {
    const { timeZone } = settings.values.general;
    return stores.maintenance.list().map(({ position: _, ...window }) => ({
      ...window,
      active: window.enabled && isScheduleActive(window.schedule, Date.now(), timeZone),
    }));
  });

  app.post('/maintenance', admin, async (request) => {
    const input = parseInput(maintenanceInputSchema, request.body);
    const id = uniqueId(input.name, 'maintenance', stores.maintenance.has);
    stores.maintenance.insert({ id, ...input });
    context.audit(request, 'maintenance.create', id);
    context.changed('alerts', 'services');
    return { id };
  });

  app.patch<Params>('/maintenance/:id', admin, async (request) => {
    const window = getEditable(stores.maintenance, request.params.id, 'Maintenance window');
    const { id, position: _position, source: _source, ...current } = window;
    const body = request.body as object;
    stores.maintenance.update(id, parseInput(maintenanceInputSchema, { ...current, ...body }));
    context.audit(request, 'maintenance.update', id);
    context.changed('alerts', 'services');
    return { id };
  });

  app.delete<Params>('/maintenance/:id', admin, async (request) => {
    const { id } = getEditable(stores.maintenance, request.params.id, 'Maintenance window');
    stores.maintenance.remove(id);
    context.audit(request, 'maintenance.delete', id);
    context.changed('alerts', 'services');
    return { ok: true };
  });

  // Notification channels

  /** Fills masked secrets from the saved channel, validates everything, and encrypts it again. */
  function sealConfig(type: string, config: Record<string, unknown>, previous?: StoredConfig) {
    const definition = getChannelDefinition(type);
    if (!definition) throw new HttpError(400, `Unknown channel type "${type}"`);
    const stored = secrets.seal(definition.fields, config, previous);
    const valid = parseInput(definition.config, secrets.open(stored), 'config.');
    return secrets.seal(definition.fields, valid);
  }

  app.get(
    '/channels',
    admin,
    async (): Promise<ChannelView[]> =>
      stores.channels.list().map((channel) => {
        const { id, name, type, enabled, source } = channel;
        const config = secrets.mask(channel);
        return { id, name, type: type as ChannelType, enabled, source, config };
      }),
  );

  app.post('/channels', admin, async (request) => {
    const { config, ...input } = parseInput(channelInputSchema, request.body);
    const id = uniqueId(input.name, 'channel', stores.channels.has);
    stores.channels.insert({ id, ...input, ...sealConfig(input.type, config) });
    context.audit(request, 'channel.create', id, input.type);
    context.changed('channels');
    return { id };
  });

  app.patch<Params>('/channels/:id', admin, async (request) => {
    const channel = getEditable(stores.channels, request.params.id, 'Channel');
    const { name, type, enabled } = channel;
    const { config, ...input } = parseInput(channelInputSchema, {
      name,
      enabled,
      config: secrets.mask(channel),
      ...(request.body as object),
      type,
    });
    stores.channels.update(channel.id, { ...input, ...sealConfig(type, config, channel) });
    context.audit(request, 'channel.update', channel.id);
    context.changed('channels');
    return { id: channel.id };
  });

  app.delete<Params>('/channels/:id', admin, async (request) => {
    const { id } = getEditable(stores.channels, request.params.id, 'Channel');
    stores.channels.remove(id);
    context.audit(request, 'channel.delete', id);
    context.changed('channels');
    return { ok: true };
  });

  /** Sends a test message with the given settings, which do not have to be saved yet. */
  app.post('/channels/test', admin, async (request) => {
    const { id, type, config } = parseInput(testChannelSchema, request.body);
    const saved = id ? stores.channels.get(id) : undefined;
    const stored = sealConfig(type, config, saved?.type === type ? saved : undefined);
    const { siteTitle } = settings.values.general;
    context.audit(request, 'channel.test', id ?? type);
    try {
      await sendNotification(type, secrets.open(stored), {
        event: 'test',
        title: `Test from ${siteTitle}`,
        message: 'If you can read this, the notification channel works.',
        time: new Date().toISOString(),
        service: { id: 'test', name: 'Test', url: '', group: '' },
      });
    } catch (error) {
      throw new HttpError(502, `Sending failed: ${errorMessage(error)}`);
    }
    return { ok: true };
  });

  app.get(
    '/notifications',
    admin,
    async (): Promise<NotificationView[]> =>
      stores.notifications
        .list(100)
        .map(({ id, createdAt, sentAt, event, title, channelName, status, error }) => ({
          id,
          createdAt,
          sentAt,
          event,
          title,
          channelName,
          status,
          error,
        })),
  );
}
