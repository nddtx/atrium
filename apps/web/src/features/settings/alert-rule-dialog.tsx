import type { AlertRuleView } from '@atrium/shared';
import { Link } from 'react-router';
import { api } from '../../lib/api.ts';
import { invalidate, useChannels } from '../../lib/queries.ts';
import { Button } from '../../ui/button.tsx';
import { CheckboxList } from '../../ui/checkbox-list.tsx';
import { Dialog } from '../../ui/dialog.tsx';
import { Notice } from '../../ui/feedback.tsx';
import { Field, NumberInput, Switch, TextInput } from '../../ui/field.tsx';
import { FormError } from '../forms/form-error.tsx';
import { useForm } from '../forms/use-form.ts';
import { chosenServices, ServicePicker } from './service-picker.tsx';

interface AlertRuleDialogProps {
  rule?: AlertRuleView | undefined;
  onClose: () => void;
}

export function AlertRuleDialog({ rule, onClose }: AlertRuleDialogProps) {
  const channels = useChannels().data;
  const form = useForm(
    {
      name: rule?.name ?? '',
      enabled: rule?.enabled ?? true,
      chooseSome: (rule?.services.length ?? 0) > 0,
      services: rule?.services ?? [],
      channels: rule?.channels ?? [],
      failureThreshold: (rule?.failureThreshold ?? 3) as number | null,
      cooldownMinutes: (rule?.cooldownMinutes ?? 30) as number | null,
      notifyRecovery: rule?.notifyRecovery ?? true,
    },
    async ({ chooseSome, services, ...values }) => {
      const input = { ...values, services: chosenServices(chooseSome, services) };
      if (rule) await api.patch(`/alert-rules/${rule.id}`, input);
      else await api.post('/alert-rules', input);
      await invalidate(['alerts']);
      onClose();
    },
  );
  const { values, set, errors } = form;

  return (
    <Dialog
      title={rule ? 'Edit alert rule' : 'New alert rule'}
      onClose={onClose}
      onSubmit={form.submit}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" busy={form.busy}>
            {rule ? 'Save rule' : 'Add rule'}
          </Button>
        </>
      }
    >
      <Field label="Name" required error={errors.name}>
        <TextInput
          autoFocus
          placeholder="Tell me when something is down"
          value={values.name}
          onChange={(value) => set('name', value)}
        />
      </Field>
      <ServicePicker
        value={values.services}
        chooseSome={values.chooseSome}
        onChange={(value) => set('services', value)}
        onChooseSome={(value) => set('chooseSome', value)}
      />
      {channels?.length === 0 ? (
        <Notice tone="warning" title="There is no notification channel yet">
          Add one under{' '}
          <Link to="/settings/notifications" className="underline">
            Notifications
          </Link>{' '}
          first.
        </Notice>
      ) : (
        <CheckboxList
          legend="Send to"
          options={(channels ?? []).map(({ id, name }) => ({ value: id, label: name }))}
          value={values.channels}
          onChange={(value) => set('channels', value)}
          error={errors.channels}
        />
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Alert after" help="Failed checks in a row." error={errors.failureThreshold}>
          <NumberInput
            min={1}
            max={100}
            value={values.failureThreshold}
            onChange={(value) => set('failureThreshold', value)}
          />
        </Field>
        <Field
          label="Cooldown (minutes)"
          help="Time between two outage alerts for the same service."
          error={errors.cooldownMinutes}
        >
          <NumberInput
            min={0}
            value={values.cooldownMinutes}
            onChange={(value) => set('cooldownMinutes', value)}
          />
        </Field>
      </div>
      <Switch
        label="Tell me when it recovers"
        checked={values.notifyRecovery}
        onChange={(value) => set('notifyRecovery', value)}
      />
      <Switch
        label="Rule is active"
        checked={values.enabled}
        onChange={(value) => set('enabled', value)}
      />
      <FormError message={form.message} />
    </Dialog>
  );
}
