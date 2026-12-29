import { useQuery } from '@tanstack/react-query';
import { LoaderCircle } from 'lucide-react';
import type { ReactNode } from 'react';
import { api } from '../lib/api.ts';
import { CardMessage } from './card-message.tsx';

interface CardDataProps<Data> {
  widgetId: string;
  /** Seconds between updates. The server caches results, so several visitors cost one request. */
  refreshSeconds: number;
  children: (data: Data) => ReactNode;
}

/** Loads the data of a card from its provider, and shows the waiting and error states. */
export function CardData<Data>({ widgetId, refreshSeconds, children }: CardDataProps<Data>) {
  const { data, error } = useQuery({
    // Starts with "pages", so a change of the card settings loads the data again.
    queryKey: ['pages', 'card-data', widgetId],
    queryFn: () => api.get<Data>(`/widgets/${widgetId}/data`),
    refetchInterval: refreshSeconds * 1000,
    retry: false,
  });
  // Old data is more useful than an error message.
  if (data !== undefined) return children(data);
  if (error) return <CardMessage>{error.message}</CardMessage>;
  return (
    <div role="status" className="flex h-full items-center justify-center text-muted">
      <LoaderCircle size={18} className="animate-spin" aria-label="Loading" />
    </div>
  );
}
