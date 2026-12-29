import { PASSWORD_MIN_LENGTH } from '@atrium/shared';
import { useState } from 'react';
import { api } from '../../lib/api.ts';
import { queryClient } from '../../lib/queries.ts';
import { Button } from '../../ui/button.tsx';
import { Field, TextInput } from '../../ui/field.tsx';
import { FormError } from '../forms/form-error.tsx';
import { useForm } from '../forms/use-form.ts';
import { AuthLayout } from './auth-layout.tsx';

/** The first-run wizard. It creates the admin account and signs in. */
export function SetupPage() {
  const [repeated, setRepeated] = useState('');
  const form = useForm(
    { siteTitle: 'Atrium', username: '', displayName: '', password: '' },
    async (values) => {
      if (values.password !== repeated) throw new Error('The two passwords are different');
      await api.post('/auth/setup', values);
      await queryClient.invalidateQueries();
    },
  );
  const { values, set, errors } = form;

  return (
    <AuthLayout
      title="Set up your homepage"
      description="Create the admin account. You can add more people later."
    >
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          void form.submit();
        }}
      >
        <Field label="Name of this homepage" error={errors.siteTitle}>
          <TextInput value={values.siteTitle} onChange={(value) => set('siteTitle', value)} />
        </Field>
        <Field
          label="Username"
          required
          help="Lowercase letters, digits, dots and dashes."
          error={errors.username}
        >
          <TextInput
            autoComplete="username"
            autoCapitalize="none"
            value={values.username}
            onChange={(value) => set('username', value.toLowerCase())}
          />
        </Field>
        <Field label="Display name" error={errors.displayName}>
          <TextInput
            autoComplete="name"
            value={values.displayName}
            onChange={(value) => set('displayName', value)}
          />
        </Field>
        <Field
          label="Password"
          required
          help={`At least ${PASSWORD_MIN_LENGTH} characters.`}
          error={errors.password}
        >
          <TextInput
            type="password"
            autoComplete="new-password"
            value={values.password}
            onChange={(value) => set('password', value)}
          />
        </Field>
        <Field label="Repeat password" required>
          <TextInput
            type="password"
            autoComplete="new-password"
            value={repeated}
            onChange={setRepeated}
          />
        </Field>
        <FormError message={form.message} />
        <Button type="submit" variant="primary" busy={form.busy}>
          Create account
        </Button>
      </form>
    </AuthLayout>
  );
}
