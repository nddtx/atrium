import {
  PASSWORD_MIN_LENGTH,
  type Role,
  roleDescriptions,
  roles,
  type UserView,
} from '@atrium/shared';
import { api } from '../../lib/api.ts';
import { invalidate } from '../../lib/queries.ts';
import { Button } from '../../ui/button.tsx';
import { Dialog } from '../../ui/dialog.tsx';
import { Field, Select, Switch, TextInput } from '../../ui/field.tsx';
import { toast } from '../../ui/toast.tsx';
import { FormError } from '../forms/form-error.tsx';
import { useForm } from '../forms/use-form.ts';

export const roleLabels: Record<Role, string> = {
  admin: 'Admin',
  editor: 'Editor',
  viewer: 'Viewer',
};

interface UserDialogProps {
  user?: UserView | undefined;
  onClose: () => void;
}

export function UserDialog({ user, onClose }: UserDialogProps) {
  const form = useForm(
    {
      username: user?.username ?? '',
      displayName: user?.displayName ?? '',
      role: user?.role ?? ('viewer' as const),
      disabled: user?.disabled ?? false,
      password: '',
    },
    async (values) => {
      if (user) {
        const { displayName, role, disabled } = values;
        await api.patch(`/users/${user.id}`, { displayName, role, disabled });
      } else {
        await api.post('/users', values);
      }
      await invalidate(['users']);
      onClose();
    },
  );
  const { values, set, errors } = form;

  return (
    <Dialog
      title={user ? `Edit ${user.username}` : 'New user'}
      onClose={onClose}
      onSubmit={form.submit}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" busy={form.busy}>
            {user ? 'Save user' : 'Add user'}
          </Button>
        </>
      }
    >
      {!user && (
        <Field
          label="Username"
          required
          help="Used to sign in. It cannot be changed later."
          error={errors.username}
        >
          <TextInput
            autoFocus
            autoCapitalize="none"
            value={values.username}
            onChange={(value) => set('username', value.toLowerCase())}
          />
        </Field>
      )}
      <Field label="Display name" error={errors.displayName}>
        <TextInput value={values.displayName} onChange={(value) => set('displayName', value)} />
      </Field>
      <Field label="Role" help={roleDescriptions[values.role]} error={errors.role}>
        <Select<Role>
          value={values.role}
          onChange={(value) => set('role', value)}
          options={roles.map((role) => ({ value: role, label: roleLabels[role] }))}
        />
      </Field>
      {!user && (
        <Field
          label="Password"
          required
          help={`At least ${PASSWORD_MIN_LENGTH} characters. The user can change it after signing in.`}
          error={errors.password}
        >
          <TextInput
            type="password"
            autoComplete="new-password"
            value={values.password}
            onChange={(value) => set('password', value)}
          />
        </Field>
      )}
      {user && (
        <Switch
          label="Account is disabled"
          help="A disabled user is signed out and cannot sign in."
          checked={values.disabled}
          onChange={(value) => set('disabled', value)}
        />
      )}
      <FormError message={form.message} />
    </Dialog>
  );
}

export function ResetPasswordDialog({ user, onClose }: { user: UserView; onClose: () => void }) {
  const form = useForm({ password: '' }, async (values) => {
    await api.post(`/users/${user.id}/password`, values);
    await invalidate(['users']);
    toast.success(`Password of ${user.username} changed`);
    onClose();
  });
  return (
    <Dialog
      title={`New password for ${user.username}`}
      description="The user is signed out on all devices."
      size="small"
      onClose={onClose}
      onSubmit={form.submit}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" busy={form.busy}>
            Set password
          </Button>
        </>
      }
    >
      <Field
        label="New password"
        help={`At least ${PASSWORD_MIN_LENGTH} characters.`}
        error={form.errors.password}
      >
        <TextInput
          type="password"
          autoComplete="new-password"
          value={form.values.password}
          onChange={(value) => form.set('password', value)}
        />
      </Field>
      <FormError message={form.message} />
    </Dialog>
  );
}
