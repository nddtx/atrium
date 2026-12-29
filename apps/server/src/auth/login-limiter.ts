import { MINUTE } from '../lib/time.ts';

const WINDOW = 15 * MINUTE;
const LIMIT_PER_ACCOUNT = 5;
const LIMIT_PER_ADDRESS = 20;

/**
 * Slows down password guessing. Counts failed sign-ins per address, and per address and username.
 * Usernames are never locked globally, because that would let anyone lock out an account.
 */
export class LoginLimiter {
  readonly #failures = new Map<string, number[]>();

  /** Seconds to wait, or 0 if another attempt is allowed. */
  retryAfter(ip: string, username: string, now = Date.now()): number {
    return Math.max(
      this.#wait(`ip ${ip}`, LIMIT_PER_ADDRESS, now),
      this.#wait(`account ${ip} ${username}`, LIMIT_PER_ACCOUNT, now),
    );
  }

  recordFailure(ip: string, username: string, now = Date.now()): void {
    for (const key of [`ip ${ip}`, `account ${ip} ${username}`]) {
      this.#failures.set(key, [...this.#recent(key, now), now]);
    }
    if (this.#failures.size > 10_000) this.#removeStale(now);
  }

  recordSuccess(ip: string, username: string): void {
    this.#failures.delete(`account ${ip} ${username}`);
  }

  #recent(key: string, now: number): number[] {
    return (this.#failures.get(key) ?? []).filter((at) => now - at < WINDOW);
  }

  #wait(key: string, limit: number, now: number): number {
    const recent = this.#recent(key, now);
    const oldest = recent.at(-limit);
    return oldest === undefined ? 0 : Math.ceil((oldest + WINDOW - now) / 1000);
  }

  #removeStale(now: number): void {
    for (const key of this.#failures.keys()) {
      if (this.#recent(key, now).length === 0) this.#failures.delete(key);
    }
  }
}
