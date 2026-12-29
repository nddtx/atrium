import type { UserRow } from '../db/stores/accounts.ts';
import type { Stores } from '../db/stores/index.ts';
import { verifyPassword } from './passwords.ts';

/**
 * Turns credentials into a local user.
 *
 * Sign-in has two independent steps: a provider identifies the user, then SessionManager starts
 * a session. A redirect-based method such as OIDC fits the same way: its callback route finds or
 * creates the user row and calls `sessions.start`. Roles, sessions and permissions stay unchanged.
 * See docs/authentication.md.
 */
export interface CredentialProvider {
  readonly id: string;
  /** Returns the user, or null if the credentials are wrong or the account cannot sign in. */
  authenticate(username: string, password: string): Promise<UserRow | null>;
}

export class LocalPasswordProvider implements CredentialProvider {
  readonly id = 'password';
  readonly #stores: Stores;

  constructor(stores: Stores) {
    this.#stores = stores;
  }

  async authenticate(username: string, password: string): Promise<UserRow | null> {
    const user = this.#stores.users.getByUsername(username);
    const valid = await verifyPassword(user?.passwordHash ?? null, password);
    return user && valid && !user.disabled ? user : null;
  }
}
