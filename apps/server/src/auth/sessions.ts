import { createHash, randomBytes } from 'node:crypto';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { UserRow } from '../db/stores/accounts.ts';
import type { Stores } from '../db/stores/index.ts';
import { DAY } from '../lib/time.ts';

const COOKIE = 'atrium_session';

export interface Session {
  id: string;
  csrfToken: string;
  user: UserRow;
}

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

/**
 * True if the browser reached us over HTTPS. The header is read even from untrusted proxies:
 * it only decides whether the cookie is marked Secure, which a client can only change for itself.
 */
function isHttps(request: FastifyRequest): boolean {
  const forwarded = String(request.headers['x-forwarded-proto'] ?? '');
  return request.protocol === 'https' || forwarded.split(',')[0]?.trim() === 'https';
}

export class SessionManager {
  readonly #stores: Stores;
  readonly #lifetime: number;

  constructor(stores: Stores, days: number) {
    this.#stores = stores;
    this.#lifetime = days * DAY;
  }

  /** Signs a user in: creates a session and sets the cookie. */
  start(request: FastifyRequest, reply: FastifyReply, user: UserRow): Session {
    const token = randomBytes(32).toString('base64url');
    const session = { id: hashToken(token), csrfToken: randomBytes(32).toString('base64url') };
    const now = Date.now();
    this.#stores.sessions.insert({
      ...session,
      userId: user.id,
      createdAt: now,
      expiresAt: now + this.#lifetime,
    });
    this.#stores.users.update(user.id, { lastLoginAt: now });
    this.#setCookie(request, reply, token);
    return { ...session, user };
  }

  /** Finds the session of a request. Renews it once half of its lifetime has passed. */
  resolve(request: FastifyRequest, reply?: FastifyReply): Session | null {
    const token = request.cookies[COOKIE];
    if (!token) return null;
    const found = this.#stores.sessions.find(hashToken(token));
    const now = Date.now();
    if (!found || found.user.disabled) return null;
    if (found.session.expiresAt <= now) {
      this.#stores.sessions.remove(found.session.id);
      return null;
    }
    if (reply && found.session.expiresAt - now < this.#lifetime / 2) {
      this.#stores.sessions.extend(found.session.id, now + this.#lifetime);
      this.#setCookie(request, reply, token);
    }
    return { id: found.session.id, csrfToken: found.session.csrfToken, user: found.user };
  }

  end(reply: FastifyReply, session: Session): void {
    this.#stores.sessions.remove(session.id);
    reply.clearCookie(COOKIE, { path: '/' });
  }

  #setCookie(request: FastifyRequest, reply: FastifyReply, token: string): void {
    reply.setCookie(COOKIE, token, {
      path: '/',
      httpOnly: true,
      sameSite: 'lax',
      secure: isHttps(request),
      maxAge: this.#lifetime / 1000,
    });
  }
}
