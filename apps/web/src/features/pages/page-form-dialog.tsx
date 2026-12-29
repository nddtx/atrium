import type { PageInput, Visibility } from '@atrium/shared';
import { api } from '../../lib/api.ts';
import { invalidate, useCan, useUsers } from '../../lib/queries.ts';
import { Button } from '../../ui/button.tsx';
import { CheckboxList } from '../../ui/checkbox-list.tsx';
import { Dialog } from '../../ui/dialog.tsx';
import { Field, Select, TextInput } from '../../ui/field.tsx';
import { FormError } from '../forms/form-error.tsx';
import { useForm } from '../forms/use-form.ts';
import { IconField } from '../icons/icon-picker.tsx';

export const visibilityLabels: Record<Visibility, string> = {
  public: 'Public',
  members: 'Signed-in users',
  private: 'Private',
};

const visibilityHelp: Record<Visibility, string> = {
  public: 'Anyone who can reach this site sees the page, without signing in.',
  members: 'Everyone with an account sees the page.',
  private: 'Admins, editors and the viewers you choose see the page.',
};

interface PageFormDialogProps {
  /** The page to change. Without it, the dialog adds a new page. */
  page?: (PageInput & { id: string }) | undefined;
  onClose: () => void;
  onSaved?: (id: string) => void;
}

export function PageFormDialog({ page, onClose, onSaved }: PageFormDialogProps) {
  const form = useForm<PageInput>(
    {
      name: page?.name ?? '',
      icon: page?.icon ?? 'lucide:layout-dashboard',
      visibility: page?.visibility ?? 'members',
      allowedUsers: page?.allowedUsers ?? [],
    },
    async (values) => {
      const { id } = page
        ? await api.patch<{ id: string }>(`/pages/${page.id}`, values)
        : await api.post<{ id: string }>('/pages', values);
      await invalidate(['bootstrap', 'pages']);
      onClose();
      onSaved?.(id);
    },
  );
  const { values, set, errors } = form;

  return (
    <Dialog
      title={page ? 'Page settings' : 'New page'}
      onClose={onClose}
      onSubmit={form.submit}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" busy={form.busy}>
            {page ? 'Save page' : 'Create page'}
          </Button>
        </>
      }
    >
      <Field label="Name" required error={errors.name}>
        <TextInput autoFocus value={values.name} onChange={(value) => set('name', value)} />
      </Field>
      <IconField
        value={values.icon}
        name={values.name}
        onChange={(value) => set('icon', value)}
        error={errors.icon}
      />
      <Field label="Who can see it" help={visibilityHelp[values.visibility]}>
        <Select
          value={values.visibility}
          onChange={(value) => set('visibility', value)}
          options={(['public', 'members', 'private'] as const).map((value) => ({
            value,
            label: visibilityLabels[value],
          }))}
        />
      </Field>
      {values.visibility === 'private' && (
        <ViewerPicker
          value={values.allowedUsers}
          onChange={(value) => set('allowedUsers', value)}
          error={errors.allowedUsers}
        />
      )}
      <FormError message={form.message} />
    </Dialog>
  );
}

interface ViewerPickerProps {
  value: string[];
  onChange: (usernames: string[]) => void;
  error: string | undefined;
}

/** Admins pick from a list. Editors cannot list the accounts, so they type usernames. */
function ViewerPicker({ value, onChange, error }: ViewerPickerProps) {
  return useCan('users.manage') ? (
    <ViewerCheckboxes value={value} onChange={onChange} error={error} />
  ) : (
    <Field label="Viewers" help="Usernames, separated by spaces." error={error}>
      <TextInput
        value={value.join(' ')}
        onChange={(text) => onChange(text.toLowerCase().split(/[\s,]/))}
        onBlur={() => onChange(value.filter(Boolean))}
      />
    </Field>
  );
}

function ViewerCheckboxes({ value, onChange }: ViewerPickerProps) {
  const viewers = (useUsers().data ?? []).filter((user) => user.role === 'viewer');
  return (
    <CheckboxList
      legend="Viewers with access"
      empty="There are no viewer accounts yet. You can add them in the settings under Users."
      options={viewers.map(({ username, displayName }) => ({
        value: username,
        label: displayName || username,
        detail: username,
      }))}
      value={value}
      onChange={onChange}
    />
  );
}
