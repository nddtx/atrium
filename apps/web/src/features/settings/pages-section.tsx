import type { PageSummary } from '@atrium/shared';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { useBootstrap, usePage } from '../../lib/queries.ts';
import { AppIcon } from '../../ui/app-icon.tsx';
import { Button, IconButton } from '../../ui/button.tsx';
import { Badge, FileBadge } from '../../ui/feedback.tsx';
import { DeleteDialog } from '../forms/delete-dialog.tsx';
import { PageFormDialog, visibilityLabels } from '../pages/page-form-dialog.tsx';
import { ItemList, ItemRow, OrderButtons, Section } from './section.tsx';

export function PagesSection() {
  const { pages } = useBootstrap();
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<PageSummary>();
  const [deleting, setDeleting] = useState<PageSummary>();
  return (
    <Section
      title="Pages"
      description="Pages are the tabs at the top. Each one has its own cards and visibility."
      actions={
        <Button variant="primary" icon={Plus} onClick={() => setCreating(true)}>
          New page
        </Button>
      }
    >
      <ItemList query={{ data: pages, error: null }} empty="There are no pages yet.">
        {(page, index, items) => (
          <ItemRow
            key={page.id}
            icon={<AppIcon icon={page.icon} name={page.name} className="size-5" />}
            title={
              <Link to={`/p/${page.id}`} className="hover:underline">
                {page.name}
              </Link>
            }
            badges={
              <>
                <Badge>{visibilityLabels[page.visibility]}</Badge>
                {page.source === 'file' && <FileBadge />}
              </>
            }
            actions={
              <>
                <OrderButtons
                  items={items}
                  index={index}
                  name={page.name}
                  path="/pages/order"
                  areas={['bootstrap']}
                />
                <IconButton
                  icon={Pencil}
                  label={`Edit ${page.name}`}
                  disabled={page.source === 'file'}
                  onClick={() => setEditing(page)}
                />
                <IconButton
                  icon={Trash2}
                  label={`Delete ${page.name}`}
                  disabled={page.source === 'file'}
                  onClick={() => setDeleting(page)}
                />
              </>
            }
          />
        )}
      </ItemList>
      {creating && <PageFormDialog onClose={() => setCreating(false)} />}
      {editing && <EditPage id={editing.id} onClose={() => setEditing(undefined)} />}
      {deleting && (
        <DeleteDialog
          what="page"
          name={deleting.name}
          path={`/pages/${deleting.id}`}
          areas={['bootstrap', 'pages']}
          consequence="All cards on this page are deleted too. Services and bookmarks are kept."
          onClose={() => setDeleting(undefined)}
        />
      )}
    </Section>
  );
}

/** The list of pages leaves out who has access, so the dialog waits for the complete page. */
function EditPage({ id, onClose }: { id: string; onClose: () => void }) {
  const { data } = usePage(id);
  return data ? <PageFormDialog page={data} onClose={onClose} /> : null;
}
