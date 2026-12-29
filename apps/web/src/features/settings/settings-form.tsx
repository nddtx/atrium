import type { Settings, SettingsSection, SettingsView } from '@atrium/shared';
import type { ReactNode } from 'react';
import { api } from '../../lib/api.ts';
import { invalidate, useSettings } from '../../lib/queries.ts';
import { Button } from '../../ui/button.tsx';
import { Notice, Spinner } from '../../ui/feedback.tsx';
import { toast } from '../../ui/toast.tsx';
import { FormError } from '../forms/form-error.tsx';
import { type Form, useForm } from '../forms/use-form.ts';

/** Edits one section of the settings. Only changed keys are sent to the server. */
export function useSettingsForm<S extends SettingsSection>(section: S, view: SettingsView) {
  const form = useForm<Partial<Settings[S]>>({}, async (draft) => {
    await api.patch('/settings', { [section]: draft });
    await invalidate(['settings', 'bootstrap']);
    form.reset({});
    toast.success('Settings saved');
  });
  const values: Settings[S] = { ...view.values[section], ...form.values };

  return {
    form,
    values,
    /** Props for the control. */
    bind: <K extends keyof Settings[S]>(key: K) => ({
      value: values[key],
      onChange: (value: Settings[S][K]) => form.set(key, value),
    }),
    /** The same for number fields, which are null while they are empty. The server refuses null. */
    bindNumber: (key: keyof Settings[S]) => ({
      value: values[key] as number | null,
      onChange: (value: number | null) => form.set(key, value as Settings[S][typeof key]),
    }),
    /** Props for the Field around the control. */
    describe: (key: keyof Settings[S] & string) => ({
      managed: view.managedKeys.includes(`${section}.${key}`),
      error: form.errors[`${section}.${key}`],
    }),
  };
}

/** Loads the settings before it renders a form for them. */
export function WithSettings({ children }: { children: (view: SettingsView) => ReactNode }) {
  const { data, error } = useSettings();
  if (error) return <Notice tone="error">{error.message}</Notice>;
  return data ? children(data) : <Spinner />;
}

interface SettingsFormProps {
  form: Form<object>;
  children: ReactNode;
}

/** The form element with its save bar, which appears once something changed. */
export function SettingsForm({ form, children }: SettingsFormProps) {
  const changed = Object.keys(form.values).length > 0;
  return (
    <form
      noValidate
      className="flex flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        void form.submit();
      }}
    >
      {children}
      <FormError message={form.message} />
      {changed && (
        <div className="sticky bottom-4 z-10 flex items-center justify-end gap-2 rounded-card border border-line bg-surface p-3 shadow-high">
          <span className="mr-auto text-sm">You have unsaved changes.</span>
          <Button onClick={() => form.reset({})}>Discard</Button>
          <Button type="submit" variant="primary" busy={form.busy}>
            Save changes
          </Button>
        </div>
      )}
    </form>
  );
}
