import { type ReactNode, useEffect, useState } from 'react';
import { Header } from './header.tsx';
import { QuickSearch } from './quick-search.tsx';

function isTyping(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))
  );
}

interface LayoutProps {
  actions?: ReactNode;
  children: ReactNode;
}

/** The frame of every screen after sign-in: skip link, header and quick search. */
export function Layout({ actions, children }: LayoutProps) {
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const shortcut = (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k';
      const slash = event.key === '/' && !isTyping(event.target);
      if ((!shortcut && !slash) || document.querySelector('dialog[open]')) return;
      event.preventDefault();
      setSearching(true);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <>
      <a
        href="#content"
        className="sr-only z-50 rounded-control bg-surface px-4 py-2 focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Skip to content
      </a>
      <Header onSearch={() => setSearching(true)} actions={actions} />
      <main
        id="content"
        tabIndex={-1}
        className="mx-auto max-w-[120rem] px-4 py-5 outline-none sm:px-6"
      >
        {children}
      </main>
      {searching && <QuickSearch onClose={() => setSearching(false)} />}
    </>
  );
}
