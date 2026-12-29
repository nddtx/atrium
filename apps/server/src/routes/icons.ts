import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { requirePermission } from '../auth/guards.ts';
import type { AppContext } from '../context.ts';
import { HttpError, parseInput } from '../lib/errors.ts';

const searchSchema = z.object({ q: z.string().trim().max(100).default('') });

export function registerIconRoutes(app: FastifyInstance, context: AppContext): void {
  const editor = { preHandler: requirePermission('content.edit') };

  /** Open to everyone, because public pages show icons too. */
  app.get<{ Params: { set: string; name: string } }>(
    '/icons/:set/:name',
    async (request, reply) => {
      const icon = await context.icons.read(request.params.set, request.params.name);
      return (
        reply
          .header('content-type', icon.contentType)
          .header('cache-control', 'public, max-age=604800')
          // An SVG that is opened directly must not be able to run scripts on our origin.
          .header(
            'content-security-policy',
            "default-src 'none'; style-src 'unsafe-inline'; sandbox",
          )
          .send(icon.body)
      );
    },
  );

  app.get('/icons/search', editor, async (request) => {
    const { q } = parseInput(searchSchema, request.query);
    return q ? context.icons.search(q) : [];
  });

  app.post('/icons/upload', editor, async (request) => {
    const file = await request.file({ limits: { fileSize: 1_000_000, files: 1 } });
    if (!file) throw new HttpError(400, 'Choose a file');
    const icon = await context.icons.upload(file.filename, await file.toBuffer());
    context.audit(request, 'icon.upload', icon);
    return { icon };
  });
}
