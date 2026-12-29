import { PASSWORD_MIN_LENGTH } from '@atrium/shared';
import { api } from '../../lib/api.ts';
import { Button } from '../../ui/button.tsx';
import { Dialog } from '../../ui/dialog.tsx';
import { Field, TextInput } from '../../ui/field.tsx';
import { toast } from '../../ui/toast.tsx';
import { FormError } from '../forms/form-error.tsx';
import { useForm } from '../forms/use-form.ts';

export function PasswordDialog({ onClose }: { onClose: () => void }) {
  const form = useForm({ currentPassword: '', newPassword: '' }, async (values) => {
    await api.post('/auth/password', values);
    toast.success('Password changed. Other devices were signed out.');
    onClose();
  });
  const { values, set, errors } = form;
  return (
    <Dialog
      title="Change password"
      size="small"
      onClose={onClose}
      onSubmit={form.submit}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" busy={form.busy}>
            Change password
          </Button>
        </>
      }
    >
      <Field label="Current password" error={errors.currentPassword}>
        <TextInput
          type="password"
          autoComplete="current-password"
          value={values.currentPassword}
          onChange={(value) => set('currentPassword', value)}
        />
      </Field>
      <Field
        label="New password"
        help={`At least ${PASSWORD_MIN_LENGTH} characters.`}
        error={errors.newPassword}
      >
        <TextInput
          type="password"
          autoComplete="new-password"
          value={values.newPassword}
          onChange={(value) => set('newPassword', value)}
        />
      </Field>
      <FormError message={form.message} />
    </Dialog>
  );
}
