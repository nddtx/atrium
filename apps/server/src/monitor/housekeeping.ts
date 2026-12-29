import type { FastifyBaseLogger } from 'fastify';
import type { Backups } from '../backup/backups.ts';
import { isBackupDue } from '../backup/schedule.ts';
import type { Stores } from '../db/stores/index.ts';
import type { EventBus } from '../lib/event-bus.ts';
import { DAY, localTime, MINUTE } from '../lib/time.ts';
import type { SettingsService } from '../settings.ts';

const LAST_BACKUP = 'lastScheduledBackup';
const NOTIFICATION_DAYS = 90;
const AUDIT_DAYS = 365;

/** Deletes old data and makes scheduled backups. Runs once a minute. */
export class Housekeeping {
  readonly #stores: Stores;
  readonly #settings: SettingsService;
  readonly #backups: Backups;
  readonly #events: EventBus;
  readonly #log: FastifyBaseLogger;
  #timer: NodeJS.Timeout | undefined;
  #lastCleanup = 0;

  constructor(options: {
    stores: Stores;
    settings: SettingsService;
    backups: Backups;
    events: EventBus;
    log: FastifyBaseLogger;
  }) {
    this.#stores = options.stores;
    this.#settings = options.settings;
    this.#backups = options.backups;
    this.#events = options.events;
    this.#log = options.log;
  }

  start(): void {
    this.#timer = setInterval(() => void this.run(), MINUTE);
  }

  stop(): void {
    clearInterval(this.#timer);
  }

  async run(now = Date.now()): Promise<void> {
    try {
      if (now - this.#lastCleanup > 60 * MINUTE) {
        this.#lastCleanup = now;
        this.#removeOldData(now);
      }
      await this.#backUp(now);
    } catch (error) {
      this.#log.error({ err: error }, 'Housekeeping failed');
    }
  }

  #removeOldData(now: number): void {
    const { rawHistoryDays, hourlyHistoryDays } = this.#settings.values.general;
    this.#stores.monitoring.removeOldHistory(
      now - rawHistoryDays * DAY,
      now - hourlyHistoryDays * DAY,
    );
    this.#stores.notifications.removeOlderThan(now - NOTIFICATION_DAYS * DAY);
    this.#stores.audit.removeOlderThan(now - AUDIT_DAYS * DAY);
    this.#stores.sessions.removeExpired(now);
  }

  async #backUp(now: number): Promise<void> {
    const { backup, general } = this.#settings.values;
    const lastDate = this.#stores.meta.get(LAST_BACKUP);
    if (!isBackupDue(backup, general.timeZone, lastDate, now)) return;
    // Stored first, so a backup that keeps failing is tried once per period and not every minute.
    this.#stores.meta.set(LAST_BACKUP, localTime(now, general.timeZone).date);
    const name = await this.#backups.create('scheduled');
    await this.#backups.prune(backup.keep);
    this.#log.info(`Created backup ${name}`);
    this.#events.changed('backups');
  }
}
