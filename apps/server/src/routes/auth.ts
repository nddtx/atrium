import { randomUUID } from 'node:crypto';
import {
  type Bootstrap,
  type CurrentUser,
  changePasswordSchema,
  loginSchema,
  permissions,
  setupSchema,
} from '@atrium/shared';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { can, requireUser, viewerOf } from '../auth/guards.ts';
import { hashPassword, verifyPassword } from '../auth/passwords.ts';
import type { AppContext } from '../context.ts';
import { createStarterContent } from '../db/starter-content.ts';
import { HttpError, parseInput } from '../lib/errors.ts';

function currentUser(request: FastifyRequest): CurrentUser | null {
  const user = request.session?.user;
  if (!user) return null;
  return {
    username: user.username,
    displayName: user.displayName || user.username,
    role: user.role,
    permissions: permissions.filter((permission) => can(request, permission)),
  };
}

export function registerAuthRoutes(app: FastifyInstance, context: AppContext): void {
  const { access, credentials, loginLimiter, sessions, settings, stores } = context;
  const needsSetup = () => stores.users.countActiveAdmins() === 0;

  /** Everything the web app needs to draw its first screen. */
  app.get('/bootstrap', async (request): Promise<Bootstrap> => {
    const { customCss: _, ...appearance } = settings.values.appearance;
    return {
      version: context.version,
      needsSetup: needsSetup(),
      user: currentUser(request),
      csrfToken: request.session?.csrfToken ?? null,
      revision: context.events.revision,
      general: settings.values.general,
      appearance,
      customCssVersion: context.customCssVersion(),
      pages: access
        .pages(viewerOf(request))
        .map(({ id, name, icon, visibility, source }) => ({ id, name, icon, visibility, source })),
    };
  });

  /** Creates the first admin. Only works while there is no admin who can sign in. */
  app.post('/auth/setup', async (request, reply) => {
    const input = parseInput(setupSchema, request.body);
    if (!needsSetup()) throw new HttpError(409, 'Atrium is already set up');
    const passwordHash = await hashPassword(input.password);

    const user = stores.transaction(() => {
      // Hashing takes a moment, so check again that nobody else was faster.
      if (!needsSetup()) throw new HttpError(409, 'Atrium is already set up');
      const account = { displayName: input.displayName, role: 'admin', disabled: false } as const;
      const existing = stores.users.getByUsername(input.username);
      if (existing) {
        stores.users.update(existing.id, { ...account, passwordHash });
      } else {
        stores.users.insert({
          ...account,
          id: randomUUID(),
          username: input.username,
          passwordHash,
          source: 'ui',
          createdAt: Date.now(),
          lastLoginAt: null,
        });
      }
      return stores.users.getByUsername(input.username);
    });
    if (!user) throw new Error('The admin account was not created');

    if (!settings.managedKeys.includes('general.siteTitle')) {
      settings.update({ general: { siteTitle: input.siteTitle } });
    }
    createStarterContent(stores);
    request.session = sessions.start(request, reply, user);
    context.audit(request, 'setup.complete', user.username);
    context.changed('bootstrap', 'pages', 'users');
    return { ok: true };
  });

  app.post('/auth/login', async (request, reply) => {
    const { username, password } = parseInput(loginSchema, request.body);
    const wait = loginLimiter.retryAfter(request.ip, username);
    if (wait > 0) {
      reply.header('retry-after', wait);
      const minutes = Math.ceil(wait / 60);
      throw new HttpError(429, `Too many failed attempts. Try again in ${minutes} min.`);
    }
    const user = await credentials.authenticate(username, password);
    if (!user) {
      loginLimiter.recordFailure(request.ip, username);
      context.audit(request, 'auth.login-failed', username);
      throw new HttpError(401, 'Wrong username or password');
    }
    loginLimiter.recordSuccess(request.ip, username);
    if (request.session) stores.sessions.remove(request.session.id);
    request.session = sessions.start(request, reply, user);
    context.audit(request, 'auth.login', user.username);
    return { ok: true };
  });

  app.post('/auth/logout', async (request, reply) => {
    if (request.session) sessions.end(reply, request.session);
    return { ok: true };
  });

  /** Changes the user's own password and signs them out on other devices. */
  app.post('/auth/password', { preHandler: requireUser }, async (request) => {
    const { currentPassword, newPassword } = parseInput(changePasswordSchema, request.body);
    const session = request.session;
    if (!session) throw new HttpError(401, 'Sign in to continue');
    const { username, id, passwordHash } = session.user;
    if (loginLimiter.retryAfter(request.ip, username) > 0) {
      throw new HttpError(429, 'Too many failed attempts. Try again later.');
    }
    if (!(await verifyPassword(passwordHash, currentPassword))) {
      loginLimiter.recordFailure(request.ip, username);
      const message = 'The current password is wrong';
      throw new HttpError(400, message, { currentPassword: message });
    }
    stores.users.update(id, { passwordHash: await hashPassword(newPassword) });
    stores.sessions.removeByUser(id, session.id);
    context.audit(request, 'auth.password-changed', username);
    return { ok: true };
  });
}
