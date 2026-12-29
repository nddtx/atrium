import type { ReactNode } from 'react';

/** A short text in place of the content, for example when a card is not set up yet. */
export function CardMessage({ children }: { children: ReactNode }) {
  return (
    <p className="flex h-full items-center justify-center text-center text-muted text-sm">
      {children}
    </p>
  );
}
