import type { BookmarkGroupView } from '@atrium/shared';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useBookmarkGroups } from '../../lib/queries.ts';
import { AppIcon } from '../../ui/app-icon.tsx';
import { Button, IconButton } from '../../ui/button.tsx';
import { FileBadge } from '../../ui/feedback.tsx';
import { BookmarkGroupDialog } from '../bookmarks/bookmark-group-dialog.tsx';
import { DeleteDialog } from '../forms/delete-dialog.tsx';
import { ItemList, ItemRow, OrderButtons, Section } from './section.tsx';

type OpenDialog = { type: 'new' } | { type: 'edit' | 'delete'; group: BookmarkGroupView };

export function BookmarksSection() {
  const groups = useBookmarkGroups();
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const close = () => setDialog(null);
  return (
    <Section
      title="Bookmarks"
      description="Groups of links. Show a group on a page with a bookmark card."
      actions={
        <Button variant="primary" icon={Plus} onClick={() => setDialog({ type: 'new' })}>
          New group
        </Button>
      }
    >
      <ItemList query={groups} empty="There are no bookmarks yet.">
        {(group, index, items) => (
          <ItemRow
            key={group.id}
            icon={<AppIcon icon={group.icon} name={group.name} className="size-6" />}
            title={group.name}
            badges={group.source === 'file' && <FileBadge />}
            detail={
              group.links.length > 0
                ? group.links.map((link) => link.name).join(', ')
                : 'No links yet'
            }
            actions={
              <>
                <OrderButtons
                  items={items}
                  index={index}
                  name={group.name}
                  path="/bookmark-groups/order"
                  areas={['bookmarks']}
                />
                <IconButton
                  icon={Pencil}
                  label={`Edit ${group.name}`}
                  disabled={group.source === 'file'}
                  onClick={() => setDialog({ type: 'edit', group })}
                />
                <IconButton
                  icon={Trash2}
                  label={`Delete ${group.name}`}
                  disabled={group.source === 'file'}
                  onClick={() => setDialog({ type: 'delete', group })}
                />
              </>
            }
          />
        )}
      </ItemList>
      {dialog?.type === 'new' && <BookmarkGroupDialog onClose={close} />}
      {dialog?.type === 'edit' && <BookmarkGroupDialog group={dialog.group} onClose={close} />}
      {dialog?.type === 'delete' && (
        <DeleteDialog
          what="group"
          name={dialog.group.name}
          path={`/bookmark-groups/${dialog.group.id}`}
          areas={['bookmarks']}
          consequence="All links in this group are deleted too."
          onClose={close}
        />
      )}
    </Section>
  );
}
