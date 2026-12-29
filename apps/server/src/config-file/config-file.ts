import { readFile, stat } from 'node:fs/promises';
import type { ConfigFileStatus } from '@atrium/shared';
import type { FastifyBaseLogger } from 'fastify';
import { errorMessage } from '../lib/errors.ts';
import { SECOND } from '../lib/time.ts';
import type { ConfigApplier } from './apply.ts';
import { parseConfig } from './parse.ts';

const POLL_INTERVAL = 3 * SECOND;

/**
 * Loads config.yaml at startup and again whenever it changes.
 *
 * The file is polled, because change events are unreliable on bind mounts and network shares.
 * A file with errors, or a missing file, leaves the last good configuration in place.
 */
export class ConfigFile {
  readonly #path: string;
  readonly #applier: ConfigApplier;
  readonly #log: FastifyBaseLogger;
  readonly #onApplied: () => void;
  /** Modification time and size of the version that was loaded last. */
  #version = '';
  #status: ConfigFileStatus;
  #timer: NodeJS.Timeout | undefined;
  #loading: Promise<void> | undefined;

  constructor(options: {
    path: string;
    applier: ConfigApplier;
    log: FastifyBaseLogger;
    onApplied: () => void;
  }) {
    this.#path = options.path;
    this.#applier = options.applier;
    this.#log = options.log;
    this.#onApplied = options.onApplied;
    this.#status = { path: options.path, exists: false, loadedAt: null, errors: [] };
  }

  get status(): ConfigFileStatus {
    return this.#status;
  }

  async start(): Promise<void> {
    await this.check();
    this.#timer = setInterval(() => void this.check(), POLL_INTERVAL);
  }

  async stop(): Promise<void> {
    clearInterval(this.#timer);
    await this.#loading;
  }

  /** Loads the file if it changed since the last time, or always with `force`. */
  check(force = false): Promise<void> {
    this.#loading ??= this.#check(force)
      .catch((error) => this.#log.error({ err: error }, 'Could not read the configuration file'))
      .finally(() => {
        this.#loading = undefined;
      });
    return this.#loading;
  }

  async #check(force: boolean): Promise<void> {
    const info = await stat(this.#path).catch(() => null);
    if (!info?.isFile()) {
      if (this.#status.exists) this.#log.warn('The configuration file is gone');
      this.#version = '';
      this.#status = { ...this.#status, exists: false, errors: [] };
      return;
    }
    const version = `${info.mtimeMs} ${info.size}`;
    if (!force && version === this.#version) return;
    this.#version = version;

    const result = parseConfig(await readFile(this.#path, 'utf8'), process.env);
    if ('errors' in result) return this.#reject(result.errors);
    try {
      const { warnings } = this.#applier.apply(result.document, { source: 'file' });
      for (const warning of warnings) this.#log.warn(`Configuration file: ${warning}`);
    } catch (error) {
      return this.#reject([errorMessage(error)]);
    }
    this.#log.info(`Loaded ${this.#path}`);
    this.#status = { path: this.#path, exists: true, loadedAt: Date.now(), errors: [] };
    this.#onApplied();
  }

  #reject(errors: string[]): void {
    this.#log.error({ errors }, 'The configuration file has errors and was not applied');
    this.#status = { ...this.#status, exists: true, errors };
  }
}
