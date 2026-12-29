import { type FieldDescriptor, SECRET_MASK, secretKeysOf } from '@atrium/shared';
import type { SecretBox } from './secret-box.ts';

type Config = Record<string, unknown>;

/** A config as stored: plain keys as JSON, secret keys encrypted together. */
export interface StoredConfig {
  config: Config;
  secrets: string | null;
}

/** Splits, joins and masks the secret keys of widget and channel configs. */
export class SecretConfig {
  readonly #box: SecretBox;

  constructor(box: SecretBox) {
    this.#box = box;
  }

  /**
   * Prepares a config for storage. A secret that is missing or masked keeps the value from `previous`.
   * An empty secret clears it.
   */
  seal(fields: readonly FieldDescriptor[], config: Config, previous?: StoredConfig): StoredConfig {
    const kept = previous ? this.#openSecrets(previous) : {};
    const plain: Config = { ...config };
    const secrets: Config = {};
    for (const key of secretKeysOf(fields)) {
      const given = plain[key];
      delete plain[key];
      const value = given === undefined || given === SECRET_MASK ? kept[key] : given;
      if (value !== undefined && value !== '') secrets[key] = value;
    }
    const hasSecrets = Object.keys(secrets).length > 0;
    return {
      config: plain,
      secrets: hasSecrets ? this.#box.encrypt(JSON.stringify(secrets)) : null,
    };
  }

  /** The complete config, for use inside the server only. */
  open(stored: StoredConfig): Config {
    return { ...stored.config, ...this.#openSecrets(stored) };
  }

  /** The config for editors, with a mask in place of each secret that is set. */
  mask(stored: StoredConfig): Config {
    const masks = Object.keys(this.#openSecrets(stored)).map((key) => [key, SECRET_MASK]);
    return { ...stored.config, ...Object.fromEntries(masks) };
  }

  /** False if the secrets were encrypted with a key this server does not have. */
  isReadable(stored: StoredConfig): boolean {
    if (!stored.secrets) return true;
    try {
      this.#box.decrypt(stored.secrets);
      return true;
    } catch {
      return false;
    }
  }

  #openSecrets(stored: StoredConfig): Config {
    // Unreadable secrets count as missing: the user has to enter them again.
    if (!stored.secrets || !this.isReadable(stored)) return {};
    return JSON.parse(this.#box.decrypt(stored.secrets)) as Config;
  }
}
