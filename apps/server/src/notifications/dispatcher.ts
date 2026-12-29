import type { FastifyBaseLogger } from 'fastify';
import type { NotificationRow } from '../db/stores/alerting.ts';
import type { Stores } from '../db/stores/index.ts';
import { errorMessage } from '../lib/errors.ts';
import type { EventBus } from '../lib/event-bus.ts';
import type { SecretConfig } from '../lib/secret-config.ts';
import { MINUTE, SECOND } from '../lib/time.ts';
import { sendNotification } from './send.ts';
import type { NotificationMessage } from './types.ts';

/** Waiting time after the first, second, ... failed attempt. After the last one the notification fails. */
const retryDelays = [30 * SECOND, 2 * MINUTE, 10 * MINUTE];
const POLL_INTERVAL = 5 * SECOND;

/** Sends queued notifications one at a time and retries failures. */
export class NotificationDispatcher {
  readonly #stores: Stores;
  readonly #secrets: SecretConfig;
  readonly #events: EventBus;
  readonly #log: FastifyBaseLogger;
  readonly #send: typeof sendNotification;
  #timer: NodeJS.Timeout | undefined;
  #running: Promise<void> | undefined;

  constructor(options: {
    stores: Stores;
    secrets: SecretConfig;
    events: EventBus;
    log: FastifyBaseLogger;
    /** Replaces delivery in tests. */
    send?: typeof sendNotification;
  }) {
    this.#stores = options.stores;
    this.#secrets = options.secrets;
    this.#events = options.events;
    this.#log = options.log;
    this.#send = options.send ?? sendNotification;
  }

  start(): void {
    this.#stores.notifications.failInterrupted();
    this.#timer = setInterval(() => this.flush(), POLL_INTERVAL);
  }

  async stop(): Promise<void> {
    clearInterval(this.#timer);
    await this.#running;
  }

  /** Sends everything that is due. Calls while a run is in progress join that run. */
  flush(clock: () => number = Date.now): Promise<void> {
    this.#running ??= this.#sendDue(clock).finally(() => {
      this.#running = undefined;
    });
    return this.#running;
  }

  async #sendDue(clock: () => number): Promise<void> {
    for (;;) {
      const row = this.#stores.notifications.claimNext(clock());
      if (!row) return;
      await this.#deliver(row);
      this.#events.changed('notifications');
    }
  }

  async #deliver(row: NotificationRow): Promise<void> {
    try {
      const channel = this.#stores.channels.get(row.channelId);
      if (!channel) throw new Error('The channel was deleted');
      await this.#send(
        channel.type,
        this.#secrets.open(channel),
        row.payload as unknown as NotificationMessage,
      );
      this.#stores.notifications.update(row.id, {
        status: 'sent',
        sentAt: Date.now(),
        error: null,
      });
    } catch (error) {
      const delay = retryDelays[row.attempts - 1];
      this.#log.warn({ channel: row.channelName, err: error }, 'Could not send a notification');
      this.#stores.notifications.update(row.id, {
        status: delay === undefined ? 'failed' : 'pending',
        nextAttemptAt: Date.now() + (delay ?? 0),
        error: errorMessage(error).slice(0, 500),
      });
    }
  }
}
