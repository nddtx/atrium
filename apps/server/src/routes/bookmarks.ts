import { type BookmarkGroupView, bookmarkGroupInputSchema, uniqueId } from '@atrium/shared';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { requirePermission, viewerOf } from '../auth/guards.ts';
import type { AppContext } from '../context.ts';
import { assertEditable, notFound, parseInput } from '../lib/errors.ts';

const orderSchema = z.strictObject({ ids: z.array(z.string()).max(1000) });

type Params = { Params: { id: string } };

export function registerBookmarkRoutes(app: FastifyInstance, context: AppContext): void {
  const { access, stores } = context;
  const editor = { preHandler: requirePermission('content.edit') };

  function getEditable(request: FastifyRequest<Params>) {
    const group = stores.bookmarkGroups.get(request.params.id);
    if (!group) throw notFound('Bookmark group');
    assertEditable(group);
    return group;
  }

  app.get(
    '/bookmark-groups',
    async (request): Promise<BookmarkGroupView[]> =>
      access.bookmarkGroups(viewerOf(request)).map(({ position: _, ...group }) => group),
  );

  app.post('/bookmark-groups', editor, async (request) => {
    const input = parseInput(bookmarkGroupInputSchema, request.body);
    const id = uniqueId(input.name, 'bookmarks', stores.bookmarkGroups.has);
    stores.bookmarkGroups.insert({ id, ...input });
    context.audit(request, 'bookmarks.create', id);
    context.changed('bookmarks');
    return { id };
  });

  app.patch<Params>('/bookmark-groups/:id', editor, async (request) => {
    const { id, position: _position, source: _source, ...current } = getEditable(request);
    const body = request.body as object;
    stores.bookmarkGroups.update(id, parseInput(bookmarkGroupInputSchema, { ...current, ...body }));
    context.audit(request, 'bookmarks.update', id);
    context.changed('bookmarks');
    return { id };
  });

  app.delete<Params>('/bookmark-groups/:id', editor, async (request) => {
    const { id } = getEditable(request);
    stores.bookmarkGroups.remove(id);
    context.audit(request, 'bookmarks.delete', id);
    context.changed('bookmarks');
    return { ok: true };
  });

  app.put('/bookmark-groups/order', editor, async (request) => {
    const { ids } = parseInput(orderSchema, request.body);
    stores.bookmarkGroups.reorder(ids.filter((id) => stores.bookmarkGroups.has(id)));
    context.changed('bookmarks');
    return { ok: true };
  });
}
