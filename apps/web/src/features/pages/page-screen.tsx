import { getWidgetDefinition, type WidgetDefinition, type WidgetView } from '@atrium/shared';
import { Check, FileQuestion, LayoutDashboard, Pencil, Plus, Settings2 } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router';
import { useBootstrap, useCan, usePage } from '../../lib/queries.ts';
import { Button, IconButton } from '../../ui/button.tsx';
import { EmptyState, FileBadge, Notice, Spinner } from '../../ui/feedback.tsx';
import { DeleteDialog } from '../forms/delete-dialog.tsx';
import { Layout } from '../shell/layout.tsx';
import { AddCardDialog } from './add-card-dialog.tsx';
import { CardSettingsDialog } from './card-settings-dialog.tsx';
import { PageFormDialog } from './page-form-dialog.tsx';
import { PageGrid } from './page-grid.tsx';

type OpenDialog =
  | { type: 'gallery' | 'page' | 'new-page' }
  | { type: 'card'; definition: WidgetDefinition; widget?: WidgetView }
  | { type: 'delete-card'; widget: WidgetView };

export function PageScreen() {
  const { pageId = '' } = useParams();
  const { pages, user } = useBootstrap();
  const canEdit = useCan('content.edit');
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);
  const [dialog, setDialog] = useState<OpenDialog | null>(null);

  const summary = pages.find((candidate) => candidate.id === pageId);
  const { data: page, error } = usePage(summary ? pageId : '');
  const close = () => setDialog(null);
  const newPage = (
    <Button variant="primary" icon={Plus} onClick={() => setDialog({ type: 'new-page' })}>
      New page
    </Button>
  );

  if (!summary && !user) return <Navigate to={`/login?next=/p/${pageId}`} replace />;

  let actions: ReactNode = null;
  let content: ReactNode = <Spinner />;
  if (!summary && pages.length === 0) {
    content = (
      <EmptyState icon={LayoutDashboard} title="There are no pages yet" action={canEdit && newPage}>
        {canEdit ? 'Pages hold your cards.' : 'Ask an admin to give you access to a page.'}
      </EmptyState>
    );
  } else if (!summary) {
    content = (
      <EmptyState icon={FileQuestion} title="This page does not exist">
        It may have been deleted, or you may not have access to it.
      </EmptyState>
    );
  } else if (error) {
    content = <Notice tone="error">{error.message}</Notice>;
  } else if (page) {
    if (canEdit && page.source === 'file') actions = <FileBadge />;
    else if (canEdit && editing) {
      actions = (
        <>
          <Button variant="primary" icon={Plus} onClick={() => setDialog({ type: 'gallery' })}>
            Add card
          </Button>
          <IconButton
            icon={Settings2}
            label="Page settings"
            onClick={() => setDialog({ type: 'page' })}
          />
          <Button icon={Check} onClick={() => setEditing(false)}>
            Done
          </Button>
        </>
      );
    } else if (canEdit) {
      actions = (
        <Button variant="quiet" icon={Pencil} onClick={() => setEditing(true)}>
          Edit page
        </Button>
      );
    }
    content =
      page.widgets.length > 0 ? (
        <PageGrid
          page={page}
          editing={editing && canEdit && page.source === 'ui'}
          onEditCard={(widget) => {
            const definition = getWidgetDefinition(widget.type);
            if (definition) setDialog({ type: 'card', definition, widget });
          }}
          onDeleteCard={(widget) => setDialog({ type: 'delete-card', widget })}
        />
      ) : (
        <EmptyState
          icon={LayoutDashboard}
          title="This page is empty"
          action={
            canEdit &&
            page.source === 'ui' && (
              <Button
                variant="primary"
                icon={Plus}
                onClick={() => {
                  setEditing(true);
                  setDialog({ type: 'gallery' });
                }}
              >
                Add card
              </Button>
            )
          }
        >
          {canEdit && 'Add a card for a service, bookmarks, the weather and more.'}
        </EmptyState>
      );
  }

  return (
    <Layout actions={actions}>
      <h1 className="sr-only">{summary?.name ?? 'Homepage'}</h1>
      {content}
      {dialog?.type === 'gallery' && (
        <AddCardDialog
          onClose={close}
          onSelect={(definition) => setDialog({ type: 'card', definition })}
        />
      )}
      {dialog?.type === 'card' && (
        <CardSettingsDialog
          pageId={pageId}
          definition={dialog.definition}
          widget={dialog.widget}
          onClose={close}
        />
      )}
      {dialog?.type === 'delete-card' && (
        <DeleteDialog
          what="card"
          name={
            dialog.widget.title ||
            getWidgetDefinition(dialog.widget.type)?.name ||
            dialog.widget.type
          }
          path={`/widgets/${dialog.widget.id}`}
          areas={['pages']}
          consequence="Services and bookmarks on this card are kept. Only the card goes away."
          onClose={close}
        />
      )}
      {dialog?.type === 'page' && page && <PageFormDialog page={page} onClose={close} />}
      {dialog?.type === 'new-page' && (
        <PageFormDialog onClose={close} onSaved={(id) => navigate(`/p/${id}`)} />
      )}
    </Layout>
  );
}
