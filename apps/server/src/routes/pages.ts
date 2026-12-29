import {
  getWidgetDefinition,
  type PageDetail,
  pageInputSchema,
  placementSchema,
  SECRET_MASK,
  secretKeysOf,
  uniqueId,
  type WidgetView,
  widgetTitleSchema,
} from '@atrium/shared';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { can, requirePermission, viewerOf } from '../auth/guards.ts';
import type { AppContext } from '../context.ts';
import type { WidgetRow } from '../db/stores/widgets.ts';
import { assertEditable, HttpError, notFound, parseInput } from '../lib/errors.ts';

const orderSchema = z.strictObject({ ids: z.array(z.string()).max(1000) });
const layoutSchema = z.strictObject({
  widgets: z.array(z.strictObject({ id: z.string(), ...placementSchema.shape })).max(200),
});
const configSchema = z.record(z.string(), z.unknown());
const createWidgetSchema = z.strictObject({
  type: z.string(),
  title: widgetTitleSchema.default(''),
  config: configSchema.default({}),
  /** Without a position, the card goes below the others. */
  placement: placementSchema.partial().default({}),
});
const updateWidgetSchema = z.strictObject({
  title: widgetTitleSchema.optional(),
  config: configSchema.optional(),
});

type Params = { Params: { id: string } };

function originOf(url: unknown): string {
  return URL.canParse(String(url)) ? new URL(String(url)).origin : '';
}

export function registerPageRoutes(app: FastifyInstance, context: AppContext): void {
  const { access, secrets, stores } = context;
  const editor = { preHandler: requirePermission('content.edit') };

  /** Editors get the whole config with masked secrets. Others get the keys the card needs. */
  function toView(widget: WidgetRow, canEdit: boolean): WidgetView {
    const { id, pageId, type, title, x, y, w, h } = widget;
    const publicKeys = getWidgetDefinition(type)?.publicKeys;
    const visible = Object.entries(widget.config).filter(
      ([key]) => !publicKeys || publicKeys.includes(key),
    );
    const config = canEdit ? secrets.mask(widget) : Object.fromEntries(visible);
    return { id, pageId, type, title, x, y, w, h, config };
  }

  function getEditablePage(id: string) {
    const page = stores.pages.get(id);
    if (!page) throw notFound('Page');
    assertEditable(page);
    return page;
  }

  function getEditableWidget(id: string): WidgetRow {
    const widget = stores.widgets.get(id);
    if (!widget) throw notFound('Card');
    getEditablePage(widget.pageId);
    return widget;
  }

  function sealConfig(type: string, config: Record<string, unknown>, previous?: WidgetRow) {
    const definition = getWidgetDefinition(type);
    if (!definition) throw new HttpError(400, `Unknown card type "${type}"`);
    // Otherwise an editor could send a stored secret to an address of their choice.
    const movedAway = previous && originOf(previous.config.url) !== originOf(config.url);
    for (const key of secretKeysOf(definition.fields)) {
      if (movedAway && config[key] === SECRET_MASK) {
        const message = 'Enter this again, because the address changed';
        throw new HttpError(400, message, { [`config.${key}`]: message });
      }
    }
    const stored = secrets.seal(definition.fields, config, movedAway ? undefined : previous);
    const valid = parseInput(definition.config, secrets.open(stored), 'config.');
    return secrets.seal(definition.fields, valid);
  }

  app.get<Params>('/pages/:id', async (request): Promise<PageDetail> => {
    const { position: _, ...page } = access.page(viewerOf(request), request.params.id);
    const canEdit = can(request, 'content.edit');
    return {
      ...page,
      allowedUsers: canEdit ? page.allowedUsers : [],
      widgets: stores.widgets.listByPage(page.id).map((widget) => toView(widget, canEdit)),
    };
  });

  app.post('/pages', editor, async (request) => {
    const input = parseInput(pageInputSchema, request.body);
    const id = uniqueId(input.name, 'page', stores.pages.has);
    stores.pages.insert({ id, ...input });
    context.audit(request, 'page.create', id);
    context.changed('bootstrap', 'pages');
    return { id };
  });

  app.patch<Params>('/pages/:id', editor, async (request) => {
    const page = getEditablePage(request.params.id);
    const { id, position: _position, source: _source, ...current } = page;
    const input = parseInput(pageInputSchema, { ...current, ...(request.body as object) });
    stores.pages.update(id, input);
    context.audit(request, 'page.update', id);
    context.changed('bootstrap', 'pages', 'services', 'bookmarks');
    return { id };
  });

  app.delete<Params>('/pages/:id', editor, async (request) => {
    const page = getEditablePage(request.params.id);
    stores.pages.remove(page.id);
    context.audit(request, 'page.delete', page.id);
    context.changed('bootstrap', 'pages', 'services', 'bookmarks');
    return { ok: true };
  });

  app.put('/pages/order', editor, async (request) => {
    const { ids } = parseInput(orderSchema, request.body);
    stores.pages.reorder(ids.filter((id) => stores.pages.has(id)));
    context.changed('bootstrap');
    return { ok: true };
  });

  app.put<Params>('/pages/:id/layout', editor, async (request) => {
    const page = getEditablePage(request.params.id);
    const { widgets } = parseInput(layoutSchema, request.body);
    const onPage = new Set(stores.widgets.listByPage(page.id).map((widget) => widget.id));
    // Another editor may have deleted a card in the meantime.
    stores.widgets.saveLayout(widgets.filter((widget) => onPage.has(widget.id)));
    context.changed('pages');
    return { ok: true };
  });

  function announce(request: FastifyRequest, action: string, widget: { id: string; type: string }) {
    context.audit(request, action, widget.id, widget.type);
    // What a card shows also decides which services and bookmarks viewers can see.
    context.changed('pages', 'bookmarks');
    context.events.changed('services');
  }

  app.post<Params>('/pages/:id/widgets', editor, async (request) => {
    const page = getEditablePage(request.params.id);
    const { type, title, config, placement } = parseInput(createWidgetSchema, request.body);
    const stored = sealConfig(type, config);
    const size = getWidgetDefinition(type)?.defaultSize ?? { w: 3, h: 3 };
    const bottom = Math.max(0, ...stores.widgets.listByPage(page.id).map(({ y, h }) => y + h));
    const id = uniqueId(title || type, type, (candidate) => stores.widgets.has(candidate));
    const widget = { id, pageId: page.id, type, title, x: 0, y: bottom, ...size, ...placement };
    stores.widgets.insert({ ...widget, ...stored });
    announce(request, 'card.create', widget);
    return { id };
  });

  app.patch<Params>('/widgets/:id', editor, async (request) => {
    const widget = getEditableWidget(request.params.id);
    const input = parseInput(updateWidgetSchema, request.body);
    stores.widgets.update(widget.id, {
      ...(input.title !== undefined && { title: input.title }),
      ...(input.config && sealConfig(widget.type, input.config, widget)),
    });
    announce(request, 'card.update', widget);
    return { id: widget.id };
  });

  app.delete<Params>('/widgets/:id', editor, async (request) => {
    const widget = getEditableWidget(request.params.id);
    stores.widgets.remove(widget.id);
    announce(request, 'card.delete', widget);
    return { ok: true };
  });

  app.post<Params>('/widgets/:id/duplicate', editor, async (request) => {
    const widget = getEditableWidget(request.params.id);
    const id = uniqueId(widget.id, widget.type, (candidate) => stores.widgets.has(candidate));
    stores.widgets.insert({ ...widget, id, y: widget.y + widget.h });
    announce(request, 'card.create', { id, type: widget.type });
    return { id };
  });

  app.get<Params>('/widgets/:id/data', async (request) => {
    const widget = stores.widgets.get(request.params.id);
    if (!widget) throw notFound('Card');
    access.page(viewerOf(request), widget.pageId);
    try {
      return await context.widgetData.load(widget);
    } catch (error) {
      // The reason can contain internal addresses, so only editors get to see it.
      if (can(request, 'content.edit')) throw error;
      throw new HttpError(502, 'This card cannot load its data right now');
    }
  });
}
