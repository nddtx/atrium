import type { ServiceView } from '@atrium/shared';
import { useId, useState } from 'react';
import { api } from '../../lib/api.ts';
import { formatLatency } from '../../lib/format.ts';
import { invalidate, useServices } from '../../lib/queries.ts';
import { Button } from '../../ui/button.tsx';
import { Dialog } from '../../ui/dialog.tsx';
import { Notice } from '../../ui/feedback.tsx';
import { Field, Select, TextInput } from '../../ui/field.tsx';
import { FormError } from '../forms/form-error.tsx';
import { useForm } from '../forms/use-form.ts';
import { IconField } from '../icons/icon-picker.tsx';
import { type CheckDraft, CheckFields, newCheck, toDraft } from './check-fields.tsx';

interface TestResult {
  ok: boolean;
  latencyMs: number | null;
  message: string | null;
}

interface ServiceFormDialogProps {
  /** The service to change. Without it, the dialog adds a new one. */
  service?: ServiceView | undefined;
  onClose: () => void;
  onSaved?: (id: string) => void;
}

export function ServiceFormDialog({ service, onClose, onSaved }: ServiceFormDialogProps) {
  const [result, setResult] = useState<TestResult>();
  const [testing, setTesting] = useState(false);
  const form = useForm(
    {
      name: service?.name ?? '',
      url: service?.url ?? '',
      icon: service?.icon ?? '',
      description: service?.description ?? '',
      group: service?.group ?? '',
      tags: service?.tags.join(', ') ?? '',
      kind: service?.kind ?? ('internal' as const),
      check: service?.check ? toDraft(service.check) : newCheck('http'),
    },
    async ({ tags, ...values }) => {
      const input = {
        ...values,
        tags: tags
          .split(',')
          .map((tag) => tag.trim())
          .filter(Boolean),
      };
      const { id } = service
        ? await api.patch<{ id: string }>(`/services/${service.id}`, input)
        : await api.post<{ id: string }>('/services', input);
      await invalidate(['services']);
      onClose();
      onSaved?.(id);
    },
  );
  const { values, set, errors } = form;

  async function test() {
    setTesting(true);
    setResult(undefined);
    try {
      setResult(await api.post('/services/test', { url: values.url, check: values.check }));
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setResult({ ok: false, latencyMs: null, message });
    } finally {
      setTesting(false);
    }
  }

  return (
    <Dialog
      title={service ? 'Edit service' : 'New service'}
      onClose={onClose}
      onSubmit={form.submit}
      footer={
        <>
          {values.check.type !== 'none' && (
            <Button className="mr-auto" busy={testing} onClick={test}>
              Test check
            </Button>
          )}
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" busy={form.busy}>
            {service ? 'Save service' : 'Add service'}
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" required error={errors.name}>
          <TextInput autoFocus value={values.name} onChange={(value) => set('name', value)} />
        </Field>
        <Field label="Group" error={errors.group}>
          <GroupInput value={values.group} onChange={(value) => set('group', value)} />
        </Field>
      </div>
      <Field label="Address" help="Opens when you click the service." error={errors.url}>
        <TextInput
          type="url"
          placeholder="https://nas.local:5001"
          value={values.url}
          onChange={(value) => set('url', value)}
        />
      </Field>
      <IconField
        value={values.icon}
        name={values.name}
        onChange={(value) => set('icon', value)}
        error={errors.icon}
      />
      <Field label="Description" error={errors.description}>
        <TextInput value={values.description} onChange={(value) => set('description', value)} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Tags" help="Separate tags with commas." error={errors.tags}>
          <TextInput value={values.tags} onChange={(value) => set('tags', value)} />
        </Field>
        <Field label="Location">
          <Select
            value={values.kind}
            onChange={(value) => set('kind', value)}
            options={[
              { value: 'internal', label: 'Self-hosted' },
              { value: 'external', label: 'External site' },
            ]}
          />
        </Field>
      </div>
      <hr className="border-line" />
      <CheckFields
        check={values.check as CheckDraft}
        onChange={(check) => {
          set('check', check);
          setResult(undefined);
        }}
        errors={errors}
      />
      {result && (
        <div role="status">
          <Notice
            tone={result.ok ? 'info' : 'error'}
            title={result.ok ? 'The check succeeded' : 'The check failed'}
          >
            {result.ok ? `Answered in ${formatLatency(result.latencyMs)}.` : result.message}
          </Notice>
        </div>
      )}
      <FormError message={form.message} />
    </Dialog>
  );
}

/** Suggests the groups that exist. Any other text makes a new group. */
function GroupInput(props: { value: string; onChange: (value: string) => void }) {
  const listId = useId();
  const groups = new Set((useServices().data ?? []).map((service) => service.group));
  groups.delete('');
  return (
    <>
      <TextInput {...props} list={listId} placeholder="Media" />
      <datalist id={listId}>
        {[...groups].sort().map((group) => (
          <option key={group} value={group} />
        ))}
      </datalist>
    </>
  );
}
