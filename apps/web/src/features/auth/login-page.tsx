import { Navigate, useNavigate, useSearchParams } from 'react-router';
import { api } from '../../lib/api.ts';
import { queryClient, useBootstrap } from '../../lib/queries.ts';
import { Button } from '../../ui/button.tsx';
import { Field, TextInput } from '../../ui/field.tsx';
import { FormError } from '../forms/form-error.tsx';
import { useForm } from '../forms/use-form.ts';
import { AuthLayout } from './auth-layout.tsx';

/** Only accepts paths on this site, so a link cannot send people elsewhere after signing in. */
function safePath(path: string | null): string {
  return path && /^\/(?![/\\])/.test(path) ? path : '/';
}

export function LoginPage() {
  const { user, pages } = useBootstrap();
  const [search] = useSearchParams();
  const navigate = useNavigate();
  const next = safePath(search.get('next'));
  const form = useForm({ username: '', password: '' }, async (values) => {
    await api.post('/auth/login', values);
    await queryClient.invalidateQueries();
    navigate(next, { replace: true });
  });
  const { values, set } = form;

  if (user) return <Navigate to={next} replace />;
  return (
    <AuthLayout
      title="Sign in"
      description={pages.length > 0 ? 'Sign in to see all pages.' : 'Sign in to see your pages.'}
    >
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          void form.submit();
        }}
      >
        <Field label="Username">
          <TextInput
            autoFocus
            autoComplete="username"
            autoCapitalize="none"
            value={values.username}
            onChange={(value) => set('username', value)}
          />
        </Field>
        <Field label="Password">
          <TextInput
            type="password"
            autoComplete="current-password"
            value={values.password}
            onChange={(value) => set('password', value)}
          />
        </Field>
        <FormError message={form.message} />
        <Button type="submit" variant="primary" busy={form.busy}>
          Sign in
        </Button>
      </form>
    </AuthLayout>
  );
}
