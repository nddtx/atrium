import { createReadStream } from 'node:fs';
import type { FastifyInstance } from 'fastify';
import { requirePermission } from '../auth/guards.ts';
import type { AppContext } from '../context.ts';
import { HttpError } from '../lib/errors.ts';

const MAX_UPLOAD = 2_000_000_000;

type Params = { Params: { name: string } };

export function registerBackupRoutes(app: FastifyInstance, context: AppContext): void {
  const { backups, configFile, scheduler } = context;
  const admin = { preHandler: requirePermission('backups.manage') };
  let restoring = false;

  app.get('/backups', admin, async () => backups.list());

  app.post('/backups', admin, async (request) => {
    const name = await backups.create('manual');
    context.audit(request, 'backup.create', name);
    context.changed('backups');
    return { name };
  });

  app.post('/backups/upload', admin, async (request) => {
    const file = await request.file({ limits: { fileSize: MAX_UPLOAD, files: 1 } });
    if (!file) throw new HttpError(400, 'Choose a file');
    const name = await backups.upload(file.file);
    context.audit(request, 'backup.upload', name);
    context.changed('backups');
    return { name };
  });

  app.get<Params>('/backups/:name/download', admin, async (request, reply) => {
    const { name } = request.params;
    const file = backups.resolve(name);
    context.audit(request, 'backup.download', name);
    return reply
      .header('content-type', 'application/gzip')
      .header('content-disposition', `attachment; filename="${name}"`)
      .header('cache-control', 'no-store')
      .send(createReadStream(file));
  });

  app.delete<Params>('/backups/:name', admin, async (request) => {
    await backups.remove(request.params.name);
    context.audit(request, 'backup.delete', request.params.name);
    context.changed('backups');
    return { ok: true };
  });

  /** Replaces all data. Everyone has to sign in again, with the passwords from the backup. */
  app.post<Params>('/backups/:name/restore', admin, async (request) => {
    if (restoring) throw new HttpError(409, 'A restore is already running');
    restoring = true;
    try {
      await scheduler.stop();
      const result = await backups.restore(request.params.name);
      context.audit(request, 'backup.restore', request.params.name);
      context.settings.invalidate();
      // The current config.yaml stays in charge of the items it defines.
      await configFile.check(true);
      return result;
    } finally {
      scheduler.start();
      context.everythingChanged();
      context.changed('backups');
      restoring = false;
    }
  });
}
