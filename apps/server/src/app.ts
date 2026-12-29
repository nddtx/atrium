import { existsSync } from 'node:fs';
import cookie from '@fastify/cookie';
import helmet from '@fastify/helmet';
import multipart from '@fastify/multipart';
import staticFiles from '@fastify/static';
import Fastify, { type FastifyError, LogController } from 'fastify';
import packageJson from '../package.json' with { type: 'json' };
import { registerSessionHooks } from './auth/guards.ts';
import { createContext, type Overrides } from './context.ts';
import type { Env } from './env.ts';
import { HttpError } from './lib/errors.ts';
import { registerAlertRoutes } from './routes/alerts.ts';
import { registerAuthRoutes } from './routes/auth.ts';
import { registerBackupRoutes } from './routes/backups.ts';
import { registerBookmarkRoutes } from './routes/bookmarks.ts';
import { registerEventRoutes } from './routes/events.ts';
import { registerIconRoutes } from './routes/icons.ts';
import { registerPageRoutes } from './routes/pages.ts';
import { registerServiceRoutes } from './routes/services.ts';
import { registerSettingsRoutes } from './routes/settings.ts';
import { registerUserRoutes } from './routes/users.ts';

/** Builds the server without starting it. Call `context.start()` to begin checks and backups. */
export async function createApp(env: Env, overrides: Overrides = {}) {
  const app = Fastify({
    logger: { level: env.logLevel },
    logController: new LogController({ disableRequestLogging: true }),
    trustProxy: env.trustProxy,
    bodyLimit: 1_000_000,
    forceCloseConnections: true,
  });
  const context = createContext(env, packageJson.version, app.log, overrides);

  await app.register(helmet, {
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        defaultSrc: ["'self'"],
        // Icons, backgrounds and notes can use images from any address.
        imgSrc: ["'self'", 'data:', 'http:', 'https:'],
        // The iframe card can show any site.
        frameSrc: ['http:', 'https:'],
        objectSrc: ["'none'"],
        baseUri: ["'none'"],
        formAction: ["'self'"],
        frameAncestors: ["'self'"],
      },
    },
    // These need HTTPS, and Atrium also runs on plain HTTP in home networks. Caddy adds HSTS.
    strictTransportSecurity: false,
    crossOriginOpenerPolicy: false,
    originAgentCluster: false,
  });
  await app.register(cookie);
  await app.register(multipart);

  app.setErrorHandler((error: FastifyError | HttpError, request, reply) => {
    if (error instanceof HttpError) {
      const { message, fields, status } = error;
      return reply.code(status).send({ error: message, ...(fields && { fields }) });
    }
    const status = 'statusCode' in error ? (error.statusCode ?? 500) : 500;
    if (status < 500) return reply.code(status).send({ error: error.message });
    request.log.error({ err: error, method: request.method, url: request.url }, 'Request failed');
    return reply.code(500).send({ error: 'Something went wrong. The server log has the details.' });
  });

  await app.register(
    async (api) => {
      registerSessionHooks(api, context.sessions);
      api.addHook('onSend', async (_request, reply) => {
        if (!reply.hasHeader('cache-control')) reply.header('cache-control', 'no-store');
      });
      api.get('/health', async () => {
        context.stores.meta.get('health');
        return { status: 'ok' };
      });
      registerAuthRoutes(api, context);
      registerPageRoutes(api, context);
      registerServiceRoutes(api, context);
      registerBookmarkRoutes(api, context);
      registerIconRoutes(api, context);
      registerAlertRoutes(api, context);
      registerUserRoutes(api, context);
      registerSettingsRoutes(api, context);
      registerBackupRoutes(api, context);
      registerEventRoutes(api, context);
    },
    { prefix: '/api' },
  );

  const hasWebApp = existsSync(env.webDir);
  if (hasWebApp) {
    await app.register(staticFiles, {
      root: env.webDir,
      setHeaders(reply, file) {
        // File names under assets contain a hash of the content.
        const hashed = /[\\/]assets[\\/]/.test(file);
        reply.header('cache-control', hashed ? 'public, max-age=31536000, immutable' : 'no-cache');
      },
    });
  }
  app.setNotFoundHandler((request, reply) => {
    const isPage = request.method === 'GET' && !request.url.startsWith('/api');
    // The web app has its own router, so every other address gets index.html.
    if (hasWebApp && isPage) return reply.sendFile('index.html');
    return reply.code(404).send({ error: 'Not found' });
  });

  app.addHook('onClose', () => context.stop());
  return { app, context };
}
