import {
  getWidgetDefinition,
  type PageDetail,
  type WidgetDefinition,
  type WidgetView,
  widgetDefinitions,
} from '@atrium/shared';
import { Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { useBootstrap, usePage } from '../../lib/queries.ts';
import { AppIcon } from '../../ui/app-icon.tsx';
import { IconButton } from '../../ui/button.tsx';
import { FileBadge } from '../../ui/feedback.tsx';
import { DeleteDialog } from '../forms/delete-dialog.tsx';
import { CardSettingsDialog } from '../pages/card-settings-dialog.tsx';
import { ItemList, ItemRow, Section } from './section.tsx';

const definitions = widgetDefinitions as readonly unknown[] as readonly WidgetDefinition[];

const nameOf = (widget: WidgetView) =>
  widget.title || getWidgetDefinition(widget.type)?.name || widget.type;

export function WidgetsSection() {
  const { pages } = useBootstrap();
  return (
    <>
      {pages.map((page) => (
        <PageCards key={page.id} id={page.id} />
      ))}
      <Section
        title="Card types"
        description="Open a page, choose Edit page and then Add card to use one of these."
      >
        <ul className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
          {definitions.map((definition) => (
            <li key={definition.type} className="flex gap-3">
              <AppIcon
                icon={`lucide:${definition.icon}`}
                name={definition.name}
                className="mt-0.5 size-5 text-accent-text"
              />
              <div>
                <p className="font-medium text-sm">{definition.name}</p>
                <p className="text-muted text-sm">{definition.description}</p>
              </div>
            </li>
          ))}
        </ul>
      </Section>
    </>
  );
}

/** The cards of one page, for changes without opening the page. */
function PageCards({ id }: { id: string }) {
  const query = usePage(id);
  const page: PageDetail | undefined = query.data;
  const [editing, setEditing] = useState<WidgetView>();
  const [deleting, setDeleting] = useState<WidgetView>();
  const definition = editing && getWidgetDefinition(editing.type);
  const locked = page?.source === 'file';
  return (
    <Section
      title={`Cards on ${page?.name ?? '…'}`}
      actions={
        <>
          {locked && <FileBadge />}
          <Link to={`/p/${id}`} className="py-1 text-accent-text text-sm hover:underline">
            Open page
          </Link>
        </>
      }
    >
      <ItemList
        query={{ data: page?.widgets, error: query.error }}
        empty="This page has no cards yet."
      >
        {(widget) => (
          <ItemRow
            key={widget.id}
            icon={
              <AppIcon
                icon={`lucide:${getWidgetDefinition(widget.type)?.icon ?? 'square'}`}
                name={widget.type}
                className="size-5 text-muted"
              />
            }
            title={nameOf(widget)}
            detail={widget.title && getWidgetDefinition(widget.type)?.name}
            actions={
              <>
                <IconButton
                  icon={Pencil}
                  label={`Edit ${nameOf(widget)}`}
                  disabled={locked}
                  onClick={() => setEditing(widget)}
                />
                <IconButton
                  icon={Trash2}
                  label={`Delete ${nameOf(widget)}`}
                  disabled={locked}
                  onClick={() => setDeleting(widget)}
                />
              </>
            }
          />
        )}
      </ItemList>
      {editing && definition && (
        <CardSettingsDialog
          pageId={id}
          definition={definition}
          widget={editing}
          onClose={() => setEditing(undefined)}
        />
      )}
      {deleting && (
        <DeleteDialog
          what="card"
          name={nameOf(deleting)}
          path={`/widgets/${deleting.id}`}
          areas={['pages']}
          consequence="Services and bookmarks on this card are kept. Only the card goes away."
          onClose={() => setDeleting(undefined)}
        />
      )}
    </Section>
  );
}
