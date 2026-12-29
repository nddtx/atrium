import type { ChangeArea, LiveEvent } from '@atrium/shared';

type Listener = (event: LiveEvent) => void;

/** Passes live events from the server modules to the open event streams. */
export class EventBus {
  readonly #listeners = new Set<Listener>();
  readonly #startedAt = Date.now();
  #count = 0;

  /**
   * Changes with every event. A browser compares it with the revision of the data that it has
   * loaded, to find out if it has missed something.
   */
  get revision(): string {
    return `${this.#startedAt}-${this.#count}`;
  }

  subscribe(listener: Listener): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  publish(event: LiveEvent): void {
    this.#count += 1;
    for (const listener of this.#listeners) listener(event);
  }

  changed(...areas: ChangeArea[]): void {
    this.publish({ type: 'changed', areas });
  }
}
