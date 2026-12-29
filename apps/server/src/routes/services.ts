import {
  checkSchema,
  type DockerContainer,
  type HistoryRange,
  type ServiceView,
  serviceInputSchema,
  uniqueId,
} from '@atrium/shared';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { can, requirePermission, viewerOf } from '../auth/guards.ts';
import { runCheck } from '../checks/run-check.ts';
import type { AppContext } from '../context.ts';
import { assertEditable, errorMessage, HttpError, notFound, parseInput } from '../lib/errors.ts';

const orderSchema = z.strictObject({ ids: z.array(z.string()).max(1000) });
const testSchema = z.strictObject({ url: z.string().max(2048).default(''), check: checkSchema });
const historySchema = z.object({ range: z.enum(['day', 'week', 'month']).default('day') });

type Params = { Params: { id: string } };

export function registerServiceRoutes(app: FastifyInstance, context: AppContext): void {
  const { access, scheduler, status, stores } = context;
  const editor = { preHandler: requirePermission('content.edit') };

  function toView(service: ReturnType<typeof access.service>, canEdit: boolean): ServiceView {
    const { position: _, check, ...view } = service;
    const current = status.status(service);
    // Check settings and messages can contain internal addresses.
    return canEdit
      ? { ...view, check, status: current }
      : { ...view, status: { ...current, message: null } };
  }

  function getEditable(request: FastifyRequest<Params>) {
    const service = stores.services.get(request.params.id);
    if (!service) throw notFound('Service');
    assertEditable(service);
    return service;
  }

  app.get('/services', async (request): Promise<ServiceView[]> => {
    const canEdit = can(request, 'content.edit');
    return access.services(viewerOf(request)).map((service) => toView(service, canEdit));
  });

  app.get<Params>('/services/:id/history', async (request) => {
    const service = access.service(viewerOf(request), request.params.id);
    const { range } = parseInput(historySchema, request.query);
    const history = status.history(service.id, range satisfies HistoryRange);
    if (can(request, 'content.edit')) return history;
    return { ...history, events: history.events.map((event) => ({ ...event, message: null })) };
  });

  app.post('/services', editor, async (request) => {
    const input = parseInput(serviceInputSchema, request.body);
    const id = uniqueId(input.name, 'service', stores.services.has);
    stores.services.insert({ id, ...input });
    context.audit(request, 'service.create', id);
    context.changed('services');
    return { id };
  });

  app.patch<Params>('/services/:id', editor, async (request) => {
    const { id, position: _position, source: _source, ...current } = getEditable(request);
    const input = parseInput(serviceInputSchema, { ...current, ...(request.body as object) });
    stores.services.update(id, input);
    context.audit(request, 'service.update', id);
    context.changed('services');
    return { id };
  });

  app.delete<Params>('/services/:id', editor, async (request) => {
    const { id } = getEditable(request);
    stores.services.remove(id);
    context.audit(request, 'service.delete', id);
    context.changed('services');
    return { ok: true };
  });

  app.put('/services/order', editor, async (request) => {
    const { ids } = parseInput(orderSchema, request.body);
    stores.services.reorder(ids.filter((id) => stores.services.has(id)));
    context.changed('services');
    return { ok: true };
  });

  /** Checks a service right away. */
  app.post<Params>('/services/:id/check', editor, async (request) => {
    const service = stores.services.get(request.params.id);
    if (!service) throw notFound('Service');
    await scheduler.checkNow(service.id);
    return toView(service, true);
  });

  /** Runs a check once without saving anything, for the "Test" button of the form. */
  app.post('/services/test', editor, async (request) => {
    const { url, check } = parseInput(testSchema, request.body);
    if (check.type === 'none') throw new HttpError(400, 'Choose a check type first');
    return runCheck({ ...check, retries: 0 }, url);
  });

  app.get('/docker/containers', editor, async (request) => {
    if (!context.docker) return { enabled: false, containers: [] };
    try {
      const found = await context.docker.list(request.hostname);
      const services = stores.services.list();
      const containers = found.map((container): DockerContainer => {
        const { name, url } = container.suggestion;
        return {
          ...container,
          alreadyAdded: services.some(
            (service) => service.name === name || (url && service.url === url),
          ),
        };
      });
      return { enabled: true, containers };
    } catch (error) {
      throw new HttpError(502, `Could not reach Docker: ${errorMessage(error)}`);
    }
  });
}
