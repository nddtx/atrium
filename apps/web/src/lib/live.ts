import type { Bootstrap, LiveEvent, ServiceView } from '@atrium/shared';
import { useEffect } from 'react';
import { invalidate, queryClient } from './queries.ts';

function handle(event: LiveEvent): void {
  if (event.type === 'hello') {
    // Something changed after the page was loaded, or while the connection was interrupted.
    const loaded = queryClient.getQueryData<Bootstrap>(['bootstrap'])?.revision;
    if (event.revision !== loaded) void queryClient.invalidateQueries();
    return;
  }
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
    source.onmessage = (message) => handle(JSON.parse(message.data) as LiveEvent);
    return () => source.close();
  }, [identity]);
}
