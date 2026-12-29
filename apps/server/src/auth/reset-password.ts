import { randomBytes } from 'node:crypto';
import type { Stores } from '../db/stores/index.ts';
import { hashPassword } from './passwords.ts';

/**
 * The way back in for someone with access to the server: sets a random password, enables the
 * account and ends its sessions. Returns the password, or null if the user does not exist.
 */
export async function resetPassword(stores: Stores, username: string): Promise<string | null> {
  const user = stores.users.getByUsername(username.trim().toLowerCase());
  if (!user) return null;
  const password = randomBytes(12).toString('base64url');
  stores.users.update(user.id, { passwordHash: await hashPassword(password), disabled: false });
  stores.sessions.removeByUser(user.id);
  stores.audit.add({
    at: Date.now(),
    username: '(command line)',
    action: 'user.password-reset',
    target: user.username,
    detail: null,
    ip: null,
  });
  return password;
}
