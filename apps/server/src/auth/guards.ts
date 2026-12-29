import { timingSafeEqual } from 'node:crypto';
import { hasPermission, type Permission, type Viewer } from '@atrium/shared';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { HttpError } from '../lib/errors.ts';
import type { Session, SessionManager } from './sessions.ts';

declare module 'fastify' {
  interface FastifyRequest {
    /** Set for every API request. Null for visitors who are not signed in. */
    session: Session | null;
  }
}

const safeMethods = new Set(['GET', 'HEAD', 'OPTIONS']);

function equals(a: string, b: string): boolean {
  const [left, right] = [Buffer.from(a), Buffer.from(b)];
  return left.length === right.length && timingSafeEqual(left, right);
}

/** True unless the browser says that the request comes from another site. */
function isSameOrigin(request: FastifyRequest): boolean {
  const site = request.headers['sec-fetch-site'];
  if (site !== undefined) return site === 'same-origin' || site === 'none';
  const { origin } = request.headers;
  if (!origin) return true;
  try {
    return new URL(origin).host === request.headers.host;
  } catch {
    return false;
  }
}

/** Resolves the session of each request in this scope and rejects forged state-changing requests. */
export function registerSessionHooks(app: FastifyInstance, sessions: SessionManager): void {
  app.decorateRequest('session', null);
  app.addHook('onRequest', async (request, reply) => {
    request.session = sessions.resolve(request, reply);
    if (safeMethods.has(request.method)) return;

    const token = String(request.headers['x-csrf-token'] ?? '');
    const validToken = !request.session || equals(token, request.session.csrfToken);
    if (!isSameOrigin(request) || !validToken) {
      throw new HttpError(403, 'This request was blocked. Reload the page and try again.');
    }
  });
}

export function viewerOf(request: FastifyRequest): Viewer | null {
  const user = request.session?.user;
  return user ? { username: user.username, role: user.role } : null;
}

export function can(request: FastifyRequest, permission: Permission): boolean {
  return hasPermission(request.session?.user.role ?? null, permission);
}

/** Use as `preHandler`: only signed-in users may continue. */
export async function requireUser(request: FastifyRequest): Promise<void> {
  if (!request.session) throw new HttpError(401, 'Sign in to continue');
}

/** Use as `preHandler`: only users with this permission may continue. */
export function requirePermission(permission: Permission) {
  return async (request: FastifyRequest): Promise<void> => {
    await requireUser(request);
    if (!can(request, permission))
      throw new HttpError(403, 'You do not have permission to do this');
  };
}
