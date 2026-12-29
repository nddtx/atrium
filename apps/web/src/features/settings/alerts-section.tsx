import type { AlertRuleView, MaintenanceSchedule, MaintenanceView } from '@atrium/shared';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { formatDateTime } from '../../lib/format.ts';
import { useAlertRules, useChannels, useMaintenance, useServices } from '../../lib/queries.ts';
import { Button, IconButton } from '../../ui/button.tsx';
import { Badge, FileBadge } from '../../ui/feedback.tsx';
import { DeleteDialog } from '../forms/delete-dialog.tsx';
import { AlertRuleDialog } from './alert-rule-dialog.tsx';
import { MaintenanceDialog, weekdayLabels } from './maintenance-dialog.tsx';
import { ItemList, ItemRow, Section } from './section.tsx';

/** Names for a list of ids. Ids without an item are left out. */
function namesOf(ids: string[], items: { id: string; name: string }[] | undefined): string {
  return ids
    .map((id) => items?.find((item) => item.id === id)?.name)
    .filter(Boolean)
    .join(', ');
}

export function AlertsSection() {
  return (
    <>
      <AlertRules />
      <MaintenanceWindows />
    </>
  );
}

type OpenDialog<T> = { type: 'new' } | { type: 'edit' | 'delete'; item: T };

function AlertRules() {
  const rules = useAlertRules();
  const services = useServices().data;
  const channels = useChannels().data;
  const [dialog, setDialog] = useState<OpenDialog<AlertRuleView> | null>(null);
  const close = () => setDialog(null);

  function describe(rule: AlertRuleView): string {
    const what = rule.services.length === 0 ? 'Every service' : namesOf(rule.services, services);
    const times =
      rule.failureThreshold === 1
        ? '1 failed check'
        : `${rule.failureThreshold} failed checks in a row`;
    const where = namesOf(rule.channels, channels) || 'no channel';
    return `${what || 'No service'}: after ${times}, to ${where}`;
  }

  return (
    <Section
      title="Alert rules"
      description="A rule decides when a problem is worth a message, and who gets it."
      actions={
        <Button variant="primary" icon={Plus} onClick={() => setDialog({ type: 'new' })}>
          New rule
        </Button>
      }
    >
      <ItemList query={rules} empty="There are no alert rules, so no messages are sent.">
        {(rule) => (
          <ItemRow
            key={rule.id}
            title={rule.name}
            detail={describe(rule)}
            badges={
              <>
                {!rule.enabled && <Badge>Off</Badge>}
                {rule.source === 'file' && <FileBadge />}
              </>
            }
            actions={
              <>
                <IconButton
                  icon={Pencil}
                  label={`Edit ${rule.name}`}
                  disabled={rule.source === 'file'}
                  onClick={() => setDialog({ type: 'edit', item: rule })}
                />
                <IconButton
                  icon={Trash2}
                  label={`Delete ${rule.name}`}
                  disabled={rule.source === 'file'}
                  onClick={() => setDialog({ type: 'delete', item: rule })}
                />
              </>
            }
          />
        )}
      </ItemList>
      {dialog?.type === 'new' && <AlertRuleDialog onClose={close} />}
      {dialog?.type === 'edit' && <AlertRuleDialog rule={dialog.item} onClose={close} />}
      {dialog?.type === 'delete' && (
        <DeleteDialog
          what="rule"
          name={dialog.item.name}
          path={`/alert-rules/${dialog.item.id}`}
          areas={['alerts']}
          consequence="Atrium stops sending messages for this rule."
          onClose={close}
        />
      )}
    </Section>
  );
}

function describeSchedule(schedule: MaintenanceSchedule): string {
  if (schedule.type === 'once') {
    return `${formatDateTime(schedule.start)} to ${formatDateTime(schedule.end)}`;
  }
  const days = schedule.days.map((day) => weekdayLabels[day]).join(', ');
  return `${days} at ${schedule.startTime}, ${schedule.durationMinutes} minutes`;
}

function MaintenanceWindows() {
  const windows = useMaintenance();
  const services = useServices().data;
  const [dialog, setDialog] = useState<OpenDialog<MaintenanceView> | null>(null);
  const close = () => setDialog(null);
  return (
    <Section
      title="Maintenance windows"
      description="During a window, failed checks do not count as downtime and send no alerts."
      actions={
        <Button icon={Plus} onClick={() => setDialog({ type: 'new' })}>
          New window
        </Button>
      }
    >
      <ItemList query={windows} empty="There are no maintenance windows.">
        {(window) => (
          <ItemRow
            key={window.id}
            title={window.name}
            detail={`${window.services.length === 0 ? 'Every service' : namesOf(window.services, services)}: ${describeSchedule(window.schedule)}`}
            badges={
              <>
                {window.active && <Badge className="text-warn">Active now</Badge>}
                {!window.enabled && <Badge>Off</Badge>}
                {window.source === 'file' && <FileBadge />}
              </>
            }
            actions={
              <>
                <IconButton
                  icon={Pencil}
                  label={`Edit ${window.name}`}
                  disabled={window.source === 'file'}
                  onClick={() => setDialog({ type: 'edit', item: window })}
                />
                <IconButton
                  icon={Trash2}
                  label={`Delete ${window.name}`}
                  disabled={window.source === 'file'}
                  onClick={() => setDialog({ type: 'delete', item: window })}
                />
              </>
            }
          />
        )}
      </ItemList>
      {dialog?.type === 'new' && <MaintenanceDialog onClose={close} />}
      {dialog?.type === 'edit' && <MaintenanceDialog window={dialog.item} onClose={close} />}
      {dialog?.type === 'delete' && (
        <DeleteDialog
          what="window"
          name={dialog.item.name}
          path={`/maintenance/${dialog.item.id}`}
          areas={['alerts', 'services']}
          consequence="Failed checks at this time will count as downtime again."
          onClose={close}
        />
      )}
    </Section>
  );
}
