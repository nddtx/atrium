import { type MaintenanceView, type Weekday, weekdays } from '@atrium/shared';
import { api } from '../../lib/api.ts';
import { invalidate } from '../../lib/queries.ts';
import { Button } from '../../ui/button.tsx';
import { CheckboxList } from '../../ui/checkbox-list.tsx';
import { Dialog } from '../../ui/dialog.tsx';
import { Field, NumberInput, Switch, TextInput } from '../../ui/field.tsx';
import { Segmented } from '../../ui/segmented.tsx';
import { FormError } from '../forms/form-error.tsx';
import { useForm } from '../forms/use-form.ts';
import { chosenServices, ServicePicker } from './service-picker.tsx';

export const weekdayLabels: Record<Weekday, string> = {
  mon: 'Monday',
  tue: 'Tuesday',
  wed: 'Wednesday',
  thu: 'Thursday',
  fri: 'Friday',
  sat: 'Saturday',
  sun: 'Sunday',
};

/** The format of <input type="datetime-local">, in the browser's time zone. */
function toLocalInput(at: number): string {
  return new Date(at - new Date(at).getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

function toIso(local: string): string {
  const at = new Date(local);
  if (Number.isNaN(at.getTime())) throw new Error('Enter a start and an end');
  return at.toISOString();
}

interface MaintenanceDialogProps {
  window?: MaintenanceView | undefined;
  onClose: () => void;
}

export function MaintenanceDialog({ window: current, onClose }: MaintenanceDialogProps) {
  const form = useForm(
    () => {
      const schedule = current?.schedule;
      const once = schedule?.type === 'once' ? schedule : undefined;
      const weekly = schedule?.type === 'weekly' ? schedule : undefined;
      return {
        name: current?.name ?? '',
        enabled: current?.enabled ?? true,
        chooseSome: (current?.services.length ?? 0) > 0,
        services: current?.services ?? [],
        type: schedule?.type ?? ('once' as const),
        start: toLocalInput(once ? Date.parse(once.start) : Date.now()),
        end: toLocalInput(once ? Date.parse(once.end) : Date.now() + 3_600_000),
        days: weekly?.days ?? (['sun'] as Weekday[]),
        startTime: weekly?.startTime ?? '03:00',
        durationMinutes: (weekly?.durationMinutes ?? 60) as number | null,
      };
    },
    async (values) => {
      const { name, enabled, type, days, startTime, durationMinutes } = values;
      const input = {
        name,
        enabled,
        services: chosenServices(values.chooseSome, values.services),
        schedule:
          type === 'once'
            ? { type, start: toIso(values.start), end: toIso(values.end) }
            : { type, days, startTime, durationMinutes },
      };
      if (current) await api.patch(`/maintenance/${current.id}`, input);
      else await api.post('/maintenance', input);
      await invalidate(['alerts', 'services']);
      onClose();
    },
  );
  const { values, set, errors } = form;

  return (
    <Dialog
      title={current ? 'Edit maintenance window' : 'New maintenance window'}
      onClose={onClose}
      onSubmit={form.submit}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" busy={form.busy}>
            {current ? 'Save window' : 'Add window'}
          </Button>
        </>
      }
    >
      <Field label="Name" required error={errors.name}>
        <TextInput
          autoFocus
          placeholder="Weekly updates"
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
      <Segmented
        label="Schedule"
        value={values.type}
        onChange={(value) => set('type', value)}
        options={[
          { value: 'once', label: 'Once' },
          { value: 'weekly', label: 'Every week' },
        ]}
      />
      {values.type === 'once' ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Start" error={errors['schedule.start']}>
            <TextInput
              type="datetime-local"
              value={values.start}
              onChange={(value) => set('start', value)}
            />
          </Field>
          <Field label="End" error={errors['schedule.end']}>
            <TextInput
              type="datetime-local"
              value={values.end}
              onChange={(value) => set('end', value)}
            />
          </Field>
        </div>
      ) : (
        <>
          <CheckboxList
            legend="Days"
            options={weekdays.map((day) => ({ value: day, label: weekdayLabels[day] }))}
            value={values.days}
            onChange={(value) => set('days', value)}
            error={errors['schedule.days']}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Start time"
              help="In the time zone from the general settings."
              error={errors['schedule.startTime']}
            >
              <TextInput
                type="time"
                value={values.startTime}
                onChange={(value) => set('startTime', value)}
              />
            </Field>
            <Field label="Length (minutes)" error={errors['schedule.durationMinutes']}>
              <NumberInput
                min={1}
                value={values.durationMinutes}
                onChange={(value) => set('durationMinutes', value)}
              />
            </Field>
          </div>
        </>
      )}
      <Switch
        label="Window is active"
        checked={values.enabled}
        onChange={(value) => set('enabled', value)}
      />
      <FormError message={form.message} />
    </Dialog>
  );
}
