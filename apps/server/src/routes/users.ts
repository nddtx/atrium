import { randomUUID } from 'node:crypto';
import { createUserSchema, passwordSchema, type UserView, updateUserSchema } from '@atrium/shared';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { requirePermission } from '../auth/guards.ts';
import { hashPassword } from '../auth/passwords.ts';
import type { AppContext } from '../context.ts';
import { assertEditable, HttpError, notFound, parseInput } from '../lib/errors.ts';

const resetPasswordSchema = z.strictObject({ password: passwordSchema });
const auditQuerySchema = z.object({
  before: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});

type Params = { Params: { id: string } };

export function registerUserRoutes(app: FastifyInstance, context: AppContext): void {
  const { stores } = context;
  const admin = { preHandler: requirePermission('users.manage') };

  function getUser(request: FastifyRequest<Params>) {
    const user = stores.users.get(request.params.id);
    if (!user) throw notFound('User');
    return user;
  }

  /** Stops admins from locking themselves, or everyone, out. */
  function assertCanRestrict(request: FastifyRequest, user: { id: string }): void {
    if (request.session?.user.id === user.id) {
      throw new HttpError(409, 'You cannot do this to your own account');
    }
    if (stores.users.countActiveAdmins(user.id) === 0) {
      throw new HttpError(409, 'At least one admin must be able to sign in');
    }
  }

  app.get(
    '/users',
    admin,
    async (): Promise<UserView[]> =>
      stores.users
        .list()
        .map(({ passwordHash, ...user }) => ({ ...user, hasPassword: passwordHash !== null })),
  );

  app.post('/users', admin, async (request) => {
    const { password, ...input } = parseInput(createUserSchema, request.body);
    if (stores.users.getByUsername(input.username)) {
      const message = 'This username is taken';
      throw new HttpError(409, message, { username: message });
    }
    const id = randomUUID();
    const passwordHash = await hashPassword(password);
    const account = { ...input, id, passwordHash, source: 'ui' } as const;
    stores.users.insert({ ...account, createdAt: Date.now(), lastLoginAt: null });
    context.audit(request, 'user.create', input.username, input.role);
    context.changed('users');
    return { id };
  });

  app.patch<Params>('/users/:id', admin, async (request) => {
    const user = getUser(request);
    assertEditable(user);
    const { displayName, role, disabled } = parseInput(updateUserSchema, request.body);
    if (disabled === true || (role !== undefined && role !== user.role)) {
      assertCanRestrict(request, user);
    }
    stores.users.update(user.id, {
      ...(displayName !== undefined && { displayName }),
      ...(role !== undefined && { role }),
      ...(disabled !== undefined && { disabled }),
    });
    if (disabled) stores.sessions.removeByUser(user.id);
    const detail = [role && `role: ${role}`, disabled !== undefined && `disabled: ${disabled}`];
    context.audit(request, 'user.update', user.username, detail.filter(Boolean).join(', '));
    context.changed('users');
    return { id: user.id };
  });

  /** Sets a new password and signs the user out everywhere. */
  app.post<Params>('/users/:id/password', admin, async (request) => {
    const user = getUser(request);
    const { password } = parseInput(resetPasswordSchema, request.body);
    stores.users.update(user.id, { passwordHash: await hashPassword(password) });
    stores.sessions.removeByUser(user.id, request.session?.id);
    context.audit(request, 'user.password-reset', user.username);
    context.changed('users');
    return { ok: true };
  });

  app.delete<Params>('/users/:id', admin, async (request) => {
    const user = getUser(request);
    assertEditable(user);
    assertCanRestrict(request, user);
    stores.users.remove(user.id);
    context.audit(request, 'user.delete', user.username);
    context.changed('users');
    return { ok: true };
  });

  app.get('/audit', { preHandler: requirePermission('audit.view') }, async (request) => {
    const { before, limit } = parseInput(auditQuerySchema, request.query);
    return stores.audit.list(limit, before);
  });
}
