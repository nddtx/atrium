import { Search } from 'lucide-react';
import { useState } from 'react';
import { openLink, useOpenInNewTab } from '../lib/links.ts';
import type { WidgetProps } from './registry.ts';

export function SearchCard({ config }: WidgetProps<'search'>) {
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(0);
  const newTab = useOpenInNewTab();
  const engine = config.engines[selected] ?? config.engines[0];

  return (
    <search className="h-full">
      <form
        className="flex h-full min-h-10 items-center gap-2 pr-1.5 pl-4"
        onSubmit={(event) => {
          event.preventDefault();
          const text = query.trim();
          if (!engine || !text) return;
          // A function, because "$&" in the query would have a special meaning in a string.
          openLink(
            engine.url.replaceAll('%s', () => encodeURIComponent(text)),
            newTab,
          );
        }}
      >
        <Search size={18} className="shrink-0 text-muted" aria-hidden />
        <input
          type="search"
          // biome-ignore lint/a11y/noAutofocus: off by default, and the owner of the page chooses it.
          autoFocus={config.autofocus}
          aria-label={`Search with ${engine?.name}`}
          placeholder={`Search with ${engine?.name}`}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          className="h-full min-w-0 flex-1 bg-transparent outline-none"
        />
        {config.engines.length > 1 && (
          <select
            aria-label="Search engine"
            value={selected}
            onChange={(event) => setSelected(Number(event.target.value))}
            className="h-8 max-w-[40%] rounded-control bg-surface px-1.5 text-muted text-sm hover:bg-raised"
          >
            {config.engines.map(({ name }, index) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: names can repeat, and the index is the value.
              <option key={index} value={index}>
                {name}
              </option>
            ))}
          </select>
        )}
      </form>
    </search>
  );
}
