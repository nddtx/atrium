import type { UserView } from '@atrium/shared';
import { KeyRound, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { formatDateTime } from '../../lib/format.ts';
import { useBootstrap, useUsers } from '../../lib/queries.ts';
import { Button, IconButton } from '../../ui/button.tsx';
import { Badge, FileBadge } from '../../ui/feedback.tsx';
import { DeleteDialog } from '../forms/delete-dialog.tsx';
import { ItemList, ItemRow, Section } from './section.tsx';
import { ResetPasswordDialog, roleLabels, UserDialog } from './user-dialogs.tsx';

type OpenDialog = { type: 'new' } | { type: 'edit' | 'password' | 'delete'; user: UserView };

export function UsersSection() {
  const users = useUsers();
  const self = useBootstrap().user?.username;
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const close = () => setDialog(null);
  return (
    <Section
      title="Users"
      description="Admins manage everything, editors change content, and viewers only look."
      actions={
        <Button variant="primary" icon={Plus} onClick={() => setDialog({ type: 'new' })}>
          New user
        </Button>
      }
    >
      <ItemList query={users} empty="There are no users.">
        {(user) => (
          <ItemRow
            key={user.id}
            title={user.displayName || user.username}
            detail={`${user.username}, ${
              user.lastLoginAt
                ? `last signed in ${formatDateTime(user.lastLoginAt)}`
                : 'never signed in'
            }`}
            badges={
              <>
                <Badge>{roleLabels[user.role]}</Badge>
                {user.username === self && <Badge>You</Badge>}
                {user.disabled && <Badge className="text-down">Disabled</Badge>}
                {!user.hasPassword && <Badge className="text-warn">No password yet</Badge>}
                {user.source === 'file' && <FileBadge />}
              </>
            }
            actions={
              <>
                <IconButton
                  icon={KeyRound}
                  label={`Reset password of ${user.username}`}
                  onClick={() => setDialog({ type: 'password', user })}
                />
                <IconButton
                  icon={Pencil}
                  label={`Edit ${user.username}`}
                  disabled={user.source === 'file'}
                  onClick={() => setDialog({ type: 'edit', user })}
                />
                <IconButton
                  icon={Trash2}
                  label={`Delete ${user.username}`}
                  disabled={user.source === 'file' || user.username === self}
                  onClick={() => setDialog({ type: 'delete', user })}
                />
              </>
            }
          />
        )}
      </ItemList>
      {dialog?.type === 'new' && <UserDialog onClose={close} />}
      {dialog?.type === 'edit' && <UserDialog user={dialog.user} onClose={close} />}
      {dialog?.type === 'password' && <ResetPasswordDialog user={dialog.user} onClose={close} />}
      {dialog?.type === 'delete' && (
        <DeleteDialog
          what="user"
          name={dialog.user.username}
          path={`/users/${dialog.user.id}`}
          areas={['users']}
          consequence="The user is signed out and cannot sign in again. Pages and services are kept."
          onClose={close}
        />
      )}
    </Section>
  );
}
