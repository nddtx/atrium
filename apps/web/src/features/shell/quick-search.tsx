import clsx from 'clsx';
import { Search } from 'lucide-react';
import { type KeyboardEvent, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { openLink, useOpenInNewTab } from '../../lib/links.ts';
import { useBookmarkGroups, useBootstrap, useServices } from '../../lib/queries.ts';
import { AppIcon } from '../../ui/app-icon.tsx';

interface Entry {
  key: string;
  name: string;
  detail: string;
  icon: string;
  /** Lowercase text to search in. */
  search: string;
  open: () => void;
}

const MAX_RESULTS = 12;

/** Better matches come first: the name starts with the query, then a word does, then the rest. */
function rank(entry: Entry, query: string): number {
  const name = entry.name.toLowerCase();
  if (name.startsWith(query)) return 0;
  if (name.split(/\s+/).some((word) => word.startsWith(query))) return 1;
  return name.includes(query) ? 2 : 3;
}

/** Finds pages, services and bookmarks. Opens with Ctrl+K or "/". */
export function QuickSearch({ onClose }: { onClose: () => void }) {
  const { pages } = useBootstrap();
  const services = useServices().data;
  const groups = useBookmarkGroups().data;
  const newTab = useOpenInNewTab();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(0);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  useEffect(() => {
    dialogRef.current?.showModal();
  }, []);

  const entries = useMemo<Entry[]>(() => {
    const favorites = (groups ?? [])
      .flatMap((group) => group.links.map((link) => ({ ...link, group: group.name })))
      .sort((a, b) => Number(b.favorite) - Number(a.favorite));
    return [
      ...pages.map((page) => ({
        key: `page ${page.id}`,
        name: page.name,
        detail: 'Page',
        icon: page.icon,
        search: page.name.toLowerCase(),
        open: () => navigate(`/p/${page.id}`),
      })),
      ...(services ?? [])
        .filter((service) => service.url)
        .map((service) => ({
          key: `service ${service.id}`,
          name: service.name,
          detail: service.group ? `Service in ${service.group}` : 'Service',
          icon: service.icon,
          search: [service.name, service.group, service.description, ...service.tags]
            .join(' ')
            .toLowerCase(),
          open: () => openLink(service.url, newTab),
        })),
      ...favorites.map((link, index) => ({
        key: `link ${index} ${link.url}`,
        name: link.name,
        detail: `Bookmark in ${link.group}`,
        icon: link.icon,
        search: `${link.name} ${link.group} ${link.description} ${link.url}`.toLowerCase(),
        open: () => openLink(link.url, newTab),
      })),
    ];
  }, [pages, services, groups, navigate, newTab]);

  const text = query.trim().toLowerCase();
  const results = entries
    .filter((entry) => text.split(/\s+/).every((word) => entry.search.includes(word)))
    .sort((a, b) => (text ? rank(a, text) - rank(b, text) : 0))
    .slice(0, MAX_RESULTS);
  const current = Math.min(selected, results.length - 1);

  function choose(entry: Entry | undefined): void {
    if (!entry) return;
    onClose();
    entry.open();
  }

  function onKeyDown(event: KeyboardEvent): void {
    const steps: Record<string, number> = { ArrowDown: 1, ArrowUp: -1 };
    const step = steps[event.key];
    if (step && results.length > 0) {
      event.preventDefault();
      const next = (current + step + results.length) % results.length;
      setSelected(next);
      listRef.current?.children[next]?.scrollIntoView({ block: 'nearest' });
    } else if (event.key === 'Enter') {
      event.preventDefault();
      choose(results[current]);
    }
  }

  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: Escape closes the dialog already.
    <dialog
      ref={dialogRef}
      aria-label="Search"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === dialogRef.current) onClose();
      }}
      className="mx-auto mt-[12vh] w-[min(36rem,calc(100vw-2rem))] overflow-hidden rounded-card border border-line bg-surface text-ink shadow-high"
    >
      <div className="flex items-center gap-3 border-line border-b px-4">
        <Search size={18} className="shrink-0 text-muted" aria-hidden />
        <input
          autoFocus
          type="text"
          role="combobox"
          aria-expanded="true"
          aria-controls="quick-search-results"
          aria-activedescendant={results[current] ? `quick-search-${current}` : undefined}
          aria-label="Search pages, services and bookmarks"
          placeholder="Search pages, services and bookmarks"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setSelected(0);
          }}
          onKeyDown={onKeyDown}
          className="h-13 min-w-0 flex-1 bg-transparent outline-none"
        />
      </div>
      <ul
        ref={listRef}
        id="quick-search-results"
        // biome-ignore lint/a11y/noNoninteractiveElementToInteractiveRole: the list belongs to the combobox.
        role="listbox"
        aria-label="Results"
        className="scroll-area max-h-[50vh] p-1.5"
      >
        {results.map((entry, index) => (
          // biome-ignore lint/a11y/useKeyWithClickEvents: the keyboard works through the text field.
          <li
            key={entry.key}
            id={`quick-search-${index}`}
            // biome-ignore lint/a11y/noNoninteractiveElementToInteractiveRole: see above.
            role="option"
            tabIndex={-1}
            aria-selected={index === current}
            onClick={() => choose(entry)}
            onPointerMove={() => setSelected(index)}
            className={clsx(
              'flex cursor-pointer items-center gap-3 rounded-control px-3 py-2',
              index === current && 'bg-raised',
            )}
          >
            <AppIcon icon={entry.icon} name={entry.name} className="size-5" />
            <span className="min-w-0 flex-1 truncate">{entry.name}</span>
            <span className="truncate text-muted text-sm">{entry.detail}</span>
          </li>
        ))}
      </ul>
      {results.length === 0 && (
        <p className="px-4 pt-3 pb-6 text-center text-muted text-sm">
          Nothing matches this search.
        </p>
      )}
    </dialog>
  );
}
