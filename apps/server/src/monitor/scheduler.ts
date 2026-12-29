import type { ActiveCheck, Check } from '@atrium/shared';
import type { FastifyBaseLogger } from 'fastify';
import { runCheck } from '../checks/run-check.ts';
import type { Stores } from '../db/stores/index.ts';
import type { EventBus } from '../lib/event-bus.ts';
import { SECOND } from '../lib/time.ts';
import type { NotificationDispatcher } from '../notifications/dispatcher.ts';
import { recordOutcome } from './recorder.ts';
import type { StatusReader } from './status.ts';

const TICK = SECOND;
const MAX_CONCURRENT = 20;

interface Job {
  serviceId: string;
  url: string;
  check: ActiveCheck;
  /** Changes when the check or address changes, so results of an outdated check are dropped. */
  fingerprint: string;
  nextAt: number;
  running: Promise<void> | undefined;
}

const isActive = (check: Check): check is ActiveCheck => check.type !== 'none';

/**
 * Runs the checks when they are due. The next run is based on the stored time of the last check,
 * so a restart continues the schedule where it stopped.
 */
export class Scheduler {
  readonly #stores: Stores;
  readonly #status: StatusReader;
  readonly #events: EventBus;
  readonly #dispatcher: NotificationDispatcher;
  readonly #log: FastifyBaseLogger;
  readonly #run: typeof runCheck;
  readonly #jobs = new Map<string, Job>();
  #timer: NodeJS.Timeout | undefined;

  constructor(options: {
    stores: Stores;
    status: StatusReader;
    events: EventBus;
    dispatcher: NotificationDispatcher;
    log: FastifyBaseLogger;
    /** Replaces the network calls in tests. */
    run?: typeof runCheck;
  }) {
    this.#stores = options.stores;
    this.#status = options.status;
    this.#events = options.events;
    this.#dispatcher = options.dispatcher;
    this.#log = options.log;
    this.#run = options.run ?? runCheck;
  }

  start(): void {
    this.reload();
    this.#timer = setInterval(() => this.tick(), TICK);
  }

  /** Stops starting checks and waits for the running ones. */
  async stop(): Promise<void> {
    clearInterval(this.#timer);
    this.#timer = undefined;
    await Promise.all([...this.#jobs.values()].map((job) => job.running));
    this.#jobs.clear();
  }

  /** Brings the jobs in line with the services in the database. New and changed checks run at once. */
  reload(now = Date.now()): void {
    const seen = new Set<string>();
    for (const service of this.#stores.services.list()) {
      if (!isActive(service.check)) {
        this.#stores.monitoring.removeState(service.id);
        this.#stores.alertState.removeByService(service.id);
        continue;
      }
      seen.add(service.id);
      const fingerprint = JSON.stringify([service.url, service.check]);
      const current = this.#jobs.get(service.id);
      if (current?.fingerprint === fingerprint) continue;

      const lastCheckAt = this.#stores.monitoring.getState(service.id)?.lastCheckAt;
      const continues = current === undefined && lastCheckAt !== undefined;
      this.#jobs.set(service.id, {
        serviceId: service.id,
        url: service.url,
        check: service.check,
        fingerprint,
        nextAt: continues ? lastCheckAt + service.check.interval * SECOND : now,
        running: undefined,
      });
    }
    for (const id of this.#jobs.keys()) if (!seen.has(id)) this.#jobs.delete(id);
  }

  /** Starts the checks that are due, up to the concurrency limit. */
  tick(now = Date.now()): void {
    const jobs = [...this.#jobs.values()];
    let free = MAX_CONCURRENT - jobs.filter((job) => job.running).length;
    const due = jobs
      .filter((job) => !job.running && job.nextAt <= now)
      .sort((a, b) => a.nextAt - b.nextAt);
    for (const job of due) {
      if (free <= 0) return;
      free -= 1;
      this.#start(job, now);
    }
  }

  /** Runs a check now, or joins the run that is in progress. */
  async checkNow(serviceId: string): Promise<void> {
    const job = this.#jobs.get(serviceId);
    if (job) await (job.running ?? this.#start(job, Date.now()));
  }

  #start(job: Job, now: number): Promise<void> {
    job.nextAt = now + job.check.interval * SECOND;
    job.running = this.#execute(job)
      .catch((error) => this.#log.error({ err: error, service: job.serviceId }, 'Check failed'))
      .finally(() => {
        job.running = undefined;
      });
    return job.running;
  }

  async #execute(job: Job): Promise<void> {
    const outcome = await this.#run(job.check, job.url);
    if (this.#jobs.get(job.serviceId) !== job) return; // Changed or deleted in the meantime.

    const at = Date.now();
    const maintenance = this.#status.isInMaintenance(job.serviceId, at);
    recordOutcome(this.#stores, job.serviceId, outcome, { at, maintenance });
    const service = { id: job.serviceId, check: job.check };
    this.#events.publish({
      type: 'service',
      id: job.serviceId,
      status: this.#status.status(service, at),
    });
    void this.#dispatcher.flush();
  }
}
