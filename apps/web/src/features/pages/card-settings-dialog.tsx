import type { WidgetDefinition, WidgetView } from '@atrium/shared';
import { api } from '../../lib/api.ts';
import { invalidate } from '../../lib/queries.ts';
import { Button } from '../../ui/button.tsx';
import { Dialog } from '../../ui/dialog.tsx';
import { Field, TextInput } from '../../ui/field.tsx';
import { ConfigFields } from '../forms/config-fields.tsx';
import { FormError } from '../forms/form-error.tsx';
import { useForm } from '../forms/use-form.ts';

interface CardSettingsDialogProps {
  pageId: string;
  definition: WidgetDefinition;
  /** The card to change. Without it, the dialog adds a new card. */
  widget?: WidgetView | undefined;
  onClose: () => void;
}

export function CardSettingsDialog({
  pageId,
  definition,
  widget,
  onClose,
}: CardSettingsDialogProps) {
  const form = useForm(
    () => ({
      title: widget?.title ?? '',
      config: { ...definition.config.parse({}), ...widget?.config } as Record<string, unknown>,
    }),
    async (values) => {
      if (widget) await api.patch(`/widgets/${widget.id}`, values);
      else await api.post(`/pages/${pageId}/widgets`, { type: definition.type, ...values });
      await invalidate(['pages']);
      onClose();
    },
  );

  return (
    <Dialog
      title={widget ? `Edit ${definition.name.toLowerCase()}` : definition.name}
      description={widget ? undefined : definition.description}
      onClose={onClose}
      onSubmit={form.submit}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" busy={form.busy}>
            {widget ? 'Save card' : 'Add card'}
          </Button>
        </>
      }
    >
      <ConfigFields
        fields={definition.fields}
        value={form.values.config}
        onChange={(config) => form.set('config', config)}
        errors={form.errors}
        errorPrefix="config."
      />
      <Field label="Card title" help="Leave empty to show no title." error={form.errors.title}>
        <TextInput value={form.values.title} onChange={(title) => form.set('title', title)} />
      </Field>
      <FormError message={form.message} />
    </Dialog>
  );
}
