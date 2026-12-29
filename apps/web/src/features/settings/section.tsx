import type { ChangeArea } from '@atrium/shared';
import { ArrowDown, ArrowUp } from 'lucide-react';
import type { ReactNode } from 'react';
import { api } from '../../lib/api.ts';
import { invalidate } from '../../lib/queries.ts';
import { IconButton } from '../../ui/button.tsx';
import { Notice, Spinner } from '../../ui/feedback.tsx';
import { toast } from '../../ui/toast.tsx';

interface SectionProps {
  title: string;
  description?: ReactNode;
  /** Buttons at the top right, such as "New page". */
  actions?: ReactNode;
  children: ReactNode;
}

/** One titled block on a settings page. */
export function Section({ title, description, actions, children }: SectionProps) {
  return (
    <section aria-label={title} className="card p-5">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3 sm:flex-nowrap">
        <div className="min-w-0">
          <h2 className="font-semibold text-lg leading-tight">{title}</h2>
          {description && <p className="mt-1 max-w-prose text-muted text-sm">{description}</p>}
        </div>
        {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
      </div>
      {children}
    </section>
  );
}

interface ItemListProps<T> {
  query: { data: T[] | undefined; error: Error | null };
  /** Shown when there are no items. */
  empty: string;
  children: (item: T, index: number, items: T[]) => ReactNode;
}

/** A list from the server, with its waiting, error and empty states. */
export function ItemList<T>({ query, empty, children }: ItemListProps<T>) {
  if (query.error) return <Notice tone="error">{query.error.message}</Notice>;
  if (!query.data) return <Spinner />;
  if (query.data.length === 0) return <p className="py-4 text-muted text-sm">{empty}</p>;
  return <ul className="flex flex-col">{query.data.map(children)}</ul>;
}

interface ItemRowProps {
  icon?: ReactNode;
  title: ReactNode;
  detail?: ReactNode;
  badges?: ReactNode;
  actions?: ReactNode;
}

export function ItemRow({ icon, title, detail, badges, actions }: ItemRowProps) {
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 border-line border-t py-2.5 first:border-t-0">
      {icon}
      <div className="min-w-40 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="min-w-0 break-words font-medium">{title}</span>
          {badges}
        </div>
        {detail && <div className="break-words text-muted text-sm">{detail}</div>}
      </div>
      {actions && <div className="flex items-center">{actions}</div>}
    </li>
  );
}

interface OrderButtonsProps {
  items: readonly { id: string }[];
  index: number;
  name: string;
  /** API path that accepts the new order. */
  path: string;
  areas: ChangeArea[];
}

export function OrderButtons({ items, index, name, path, areas }: OrderButtonsProps) {
  async function moveTo(target: number) {
    const ids = items.map((item) => item.id);
    const [id] = ids.splice(index, 1);
    if (id) ids.splice(target, 0, id);
    try {
      await api.put(path, { ids });
      await invalidate(areas);
    } catch (error) {
      toast.error(error);
    }
  }
  return (
    <>
      <IconButton
        icon={ArrowUp}
        label={`Move ${name} up`}
        disabled={index === 0}
        onClick={() => moveTo(index - 1)}
      />
      <IconButton
        icon={ArrowDown}
        label={`Move ${name} down`}
        disabled={index === items.length - 1}
        onClick={() => moveTo(index + 1)}
      />
    </>
  );
}
