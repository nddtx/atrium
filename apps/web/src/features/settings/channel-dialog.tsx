import { type ChannelDefinition, type ChannelView, initialConfig } from '@atrium/shared';
import { useState } from 'react';
import { api } from '../../lib/api.ts';
import { invalidate } from '../../lib/queries.ts';
import { Button } from '../../ui/button.tsx';
import { Dialog } from '../../ui/dialog.tsx';
import { Notice } from '../../ui/feedback.tsx';
import { Field, Switch, TextInput } from '../../ui/field.tsx';
import { ConfigFields } from '../forms/config-fields.tsx';
import { FormError } from '../forms/form-error.tsx';
import { useForm } from '../forms/use-form.ts';

interface ChannelDialogProps {
  definition: ChannelDefinition;
  channel?: ChannelView | undefined;
  onClose: () => void;
}

export function ChannelDialog({ definition, channel, onClose }: ChannelDialogProps) {
  const [testing, setTesting] = useState(false);
  const [sent, setSent] = useState(false);
  const { type } = definition;
  const form = useForm(
    () => ({
      name: channel?.name ?? definition.name,
      enabled: channel?.enabled ?? true,
      config: { ...initialConfig(definition.config), ...channel?.config },
    }),
    async (values) => {
      if (channel) await api.patch(`/channels/${channel.id}`, values);
      else await api.post('/channels', { type, ...values });
      await invalidate(['channels']);
      onClose();
    },
  );
  const { values, set, errors } = form;

  async function sendTest() {
    setTesting(true);
    setSent(false);
    await form.attempt(async () => {
      await api.post('/channels/test', { type, config: values.config, id: channel?.id });
      setSent(true);
    });
    setTesting(false);
  }

  return (
    <Dialog
      title={channel ? `Edit ${channel.name}` : `New ${definition.name} channel`}
      onClose={onClose}
      onSubmit={form.submit}
      footer={
        <>
          <Button className="mr-auto" busy={testing} onClick={sendTest}>
            Send test
          </Button>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" busy={form.busy}>
            {channel ? 'Save channel' : 'Add channel'}
          </Button>
        </>
      }
    >
      <Field label="Name" required error={errors.name}>
        <TextInput value={values.name} onChange={(value) => set('name', value)} />
      </Field>
      <ConfigFields
        fields={definition.fields}
        value={values.config}
        onChange={(config) => {
          set('config', config);
          setSent(false);
        }}
        errors={errors}
        errorPrefix="config."
      />
      <Switch
        label="Channel is active"
        checked={values.enabled}
        onChange={(value) => set('enabled', value)}
      />
      {sent && (
        <div role="status">
          <Notice title="Test message sent">Check that it arrived.</Notice>
        </div>
      )}
      <FormError message={form.message} />
    </Dialog>
  );
}
