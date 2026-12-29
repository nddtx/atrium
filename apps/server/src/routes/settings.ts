import { configJsonSchema, type SettingsView, settingsPatchSchema } from '@atrium/shared';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { requirePermission } from '../auth/guards.ts';
import { exportDocument, toYaml } from '../config-file/export.ts';
import { parseConfig } from '../config-file/parse.ts';
import type { AppContext } from '../context.ts';
import { sanitizeCss } from '../lib/css.ts';
import { errorMessage, HttpError, parseInput } from '../lib/errors.ts';
import { flattenSettings } from '../settings.ts';

const queryFlag = z
  .enum(['true', 'false'])
  .default('false')
  .transform((value) => value === 'true');
const exportQuerySchema = z.object({ secrets: queryFlag });
const importSchema = z.strictObject({
  yaml: z.string().max(5_000_000),
  mode: z.enum(['merge', 'replace']).default('merge'),
  dryRun: z.boolean().default(false),
});

export function registerSettingsRoutes(app: FastifyInstance, context: AppContext): void {
  const { configFile, secrets, settings, stores } = context;
  const admin = { preHandler: requirePermission('settings.manage') };

  app.get(
    '/settings',
    admin,
    async (): Promise<SettingsView> => ({
      values: settings.values,
      managedKeys: settings.managedKeys,
    }),
  );

  app.patch('/settings', admin, async (request) => {
    const patch = parseInput(settingsPatchSchema, request.body);
    settings.update(patch);
    const keys = flattenSettings(patch).map(([key]) => key);
    context.audit(request, 'settings.update', undefined, keys.join(', '));
    context.changed('settings', 'bootstrap');
    return { ok: true };
  });

  /** Public, because it styles the sign-in page and public pages too. */
  app.get('/appearance/custom.css', async (_request, reply) =>
    reply
      .header('content-type', 'text/css; charset=utf-8')
      .header('cache-control', 'public, max-age=31536000, immutable')
      .send(sanitizeCss(settings.values.appearance.customCss)),
  );

  app.get('/config/schema', admin, async () => configJsonSchema());

  app.get('/config/status', admin, async () => configFile.status);

  app.post('/config/reload', admin, async (request) => {
    await configFile.check(true);
    context.audit(request, 'config.reload');
    return configFile.status;
  });

  /** Gives items from config.yaml back to the UI. Only possible after the file was removed. */
  app.post('/config/detach', admin, async (request) => {
    await configFile.check();
    if (configFile.status.exists) {
      throw new HttpError(409, 'Remove config.yaml first, or it would claim the items again');
    }
    stores.detachFromFile();
    context.audit(request, 'config.detach');
    context.everythingChanged();
    return { ok: true };
  });

  app.get('/config/export', admin, async (request, reply) => {
    const { secrets: includeSecrets } = parseInput(exportQuerySchema, request.query);
    const document = exportDocument(stores, settings, secrets, { includeSecrets });
    context.audit(request, 'config.export', undefined, includeSecrets ? 'with secrets' : undefined);
    return reply
      .header('content-type', 'application/yaml; charset=utf-8')
      .header('content-disposition', 'attachment; filename="atrium-config.yaml"')
      .header('cache-control', 'no-store')
      .send(toYaml(document));
  });

  app.post('/config/import', { ...admin, bodyLimit: 6_000_000 }, async (request) => {
    const { yaml, mode, dryRun } = parseInput(importSchema, request.body);
    const parsed = parseConfig(yaml, process.env);
    if ('errors' in parsed) throw new HttpError(400, parsed.errors.slice(0, 10).join('\n'));
    let summary: ReturnType<typeof context.applier.apply>;
    try {
      const options = { source: 'ui', replace: mode === 'replace', dryRun } as const;
      summary = context.applier.apply(parsed.document, options);
    } catch (error) {
      throw new HttpError(400, errorMessage(error));
    }
    if (!dryRun) {
      context.audit(request, 'config.import', undefined, mode);
      context.everythingChanged();
    }
    return summary;
  });
}
