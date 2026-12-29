import type { ChangeArea, LiveEvent } from '@atrium/shared';

type Listener = (event: LiveEvent) => void;

/** Passes live events from the server modules to the open event streams. */
export class EventBus {
  readonly #listeners = new Set<Listener>();

  subscribe(listener: Listener): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  publish(event: LiveEvent): void {
    for (const listener of this.#listeners) listener(event);
  }

  changed(...areas: ChangeArea[]): void {
    this.publish({ type: 'changed', areas });
  }
}
