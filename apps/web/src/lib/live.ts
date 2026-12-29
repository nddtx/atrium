import type { LiveEvent, ServiceView } from '@atrium/shared';
import { useEffect } from 'react';
import { invalidate, queryClient } from './queries.ts';

function handle(event: LiveEvent): void {
  if (event.type === 'changed') {
    void invalidate(event.areas);
    return;
  }
  queryClient.setQueryData<ServiceView[]>(['services'], (services) =>
    services?.map((service) =>
      service.id === event.id ? { ...service, status: event.status } : service,
    ),
  );
  void queryClient.invalidateQueries({ queryKey: ['history', event.id] });
}

/** Keeps the cached data up to date. `identity` changes on sign-in, which needs a new stream. */
export function useLiveUpdates(identity: string | null): void {
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new identity must reconnect.
  useEffect(() => {
    const source = new EventSource('/api/events');
    let interrupted = false;
    source.onmessage = (message) => handle(JSON.parse(message.data) as LiveEvent);
    source.onerror = () => {
      interrupted = true;
    };
    source.onopen = () => {
      // Events may have been missed, for example while the computer was asleep.
      if (interrupted) void queryClient.invalidateQueries();
      interrupted = false;
    };
    return () => source.close();
  }, [identity]);
}
