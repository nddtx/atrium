import type { BackupView, SettingsView } from '@atrium/shared';
import { Download, RotateCcw, Trash2, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { api } from '../../lib/api.ts';
import { formatBytes, formatDateTime } from '../../lib/format.ts';
import { invalidate, queryClient, useBackups } from '../../lib/queries.ts';
import { Button, IconButton } from '../../ui/button.tsx';
import { ConfirmDialog } from '../../ui/dialog.tsx';
import { Badge } from '../../ui/feedback.tsx';
import { Field, NumberInput, Select, Switch, TextInput } from '../../ui/field.tsx';
import { toast } from '../../ui/toast.tsx';
import { DeleteDialog } from '../forms/delete-dialog.tsx';
import { ConfigFileSection } from './config-file-section.tsx';
import { ItemList, ItemRow, Section } from './section.tsx';
import { SettingsForm, useSettingsForm, WithSettings } from './settings-form.tsx';

export function BackupSection() {
  return (
    <>
      <Backups />
      <WithSettings>{(view) => <ScheduleForm view={view} />}</WithSettings>
      <ConfigFileSection />
    </>
  );
}

const kindLabels: Record<BackupView['kind'], string> = {
  manual: 'Manual',
  scheduled: 'Scheduled',
  'before-restore': 'Before a restore',
  uploaded: 'Uploaded',
};

function Backups() {
  const backups = useBackups();
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<'create' | 'upload' | null>(null);
  const [dialog, setDialog] = useState<{ type: 'restore' | 'delete'; name: string } | null>(null);
  const close = () => setDialog(null);

  async function run(kind: 'create' | 'upload', action: () => Promise<unknown>, done: string) {
    setBusy(kind);
    try {
      await action();
      await invalidate(['backups']);
      toast.success(done);
    } catch (error) {
      toast.error(error);
    } finally {
      setBusy(null);
    }
  }

  return (
    <Section
      title="Backups"
      description="A backup holds the database, uploaded icons and config.yaml. The key for stored passwords is not in it, so save data/secret.key separately before you move to another machine."
      actions={
        <>
          <input
            ref={fileRef}
            type="file"
            hidden
            accept=".gz,.tgz,application/gzip"
            aria-label="Backup file"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (file)
                void run('upload', () => api.upload('/backups/upload', file), 'Backup uploaded');
            }}
          />
          <Button icon={Upload} busy={busy === 'upload'} onClick={() => fileRef.current?.click()}>
            Upload
          </Button>
          <Button
            variant="primary"
            busy={busy === 'create'}
            onClick={() => run('create', () => api.post('/backups'), 'Backup created')}
          >
            Back up now
          </Button>
        </>
      }
    >
      <ItemList query={backups} empty="There are no backups yet.">
        {(backup) => (
          <ItemRow
            key={backup.name}
            title={formatDateTime(backup.createdAt)}
            badges={<Badge>{kindLabels[backup.kind]}</Badge>}
            detail={`${backup.name}, ${formatBytes(backup.size)}`}
            actions={
              <>
                <a
                  href={`/api/backups/${encodeURIComponent(backup.name)}/download`}
                  download
                  aria-label={`Download ${backup.name}`}
                  title="Download"
                  className="inline-flex size-9 items-center justify-center rounded-control text-muted hover:bg-raised hover:text-ink"
                >
                  <Download size={18} aria-hidden />
                </a>
                <IconButton
                  icon={RotateCcw}
                  label={`Restore ${backup.name}`}
                  onClick={() => setDialog({ type: 'restore', name: backup.name })}
                />
                <IconButton
                  icon={Trash2}
                  label={`Delete ${backup.name}`}
                  onClick={() => setDialog({ type: 'delete', name: backup.name })}
                />
              </>
            }
          />
        )}
      </ItemList>
      {dialog?.type === 'restore' && <RestoreDialog name={dialog.name} onClose={close} />}
      {dialog?.type === 'delete' && (
        <DeleteDialog
          what="backup"
          name={dialog.name}
          path={`/backups/${encodeURIComponent(dialog.name)}`}
          areas={['backups']}
          consequence="The file cannot be brought back."
          onClose={close}
        />
      )}
    </Section>
  );
}

function RestoreDialog({ name, onClose }: { name: string; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function restore() {
    setBusy(true);
    setError(undefined);
    try {
      await api.post(`/backups/${encodeURIComponent(name)}/restore`);
      toast.success('Backup restored. Sign in with an account from the backup.');
      await queryClient.invalidateQueries();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : String(problem));
      setBusy(false);
    }
  }

  return (
    <ConfirmDialog
      title="Restore this backup?"
      action="Restore backup"
      busy={busy}
      error={error}
      onConfirm={restore}
      onClose={onClose}
    >
      <p>
        All pages, services, users and settings are replaced by the ones from {name}. Everyone has
        to sign in again. Atrium makes a backup of the current state first.
      </p>
    </ConfirmDialog>
  );
}

function ScheduleForm({ view }: { view: SettingsView }) {
  const { form, values, bind, bindNumber, describe } = useSettingsForm('backup', view);
  return (
    <SettingsForm form={form}>
      <Section title="Schedule">
        <div className="flex flex-col gap-4">
          <Switch
            label="Back up on a schedule"
            checked={values.enabled}
            onChange={bind('enabled').onChange}
            managed={describe('enabled').managed}
          />
          {values.enabled && (
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="How often" {...describe('frequency')}>
                <Select
                  {...bind('frequency')}
                  options={[
                    { value: 'daily', label: 'Every day' },
                    { value: 'weekly', label: 'Every week' },
                  ]}
                />
              </Field>
              <Field label="Time" {...describe('time')}>
                <TextInput type="time" {...bind('time')} />
              </Field>
              <Field
                label="Backups to keep"
                help="Older scheduled ones are deleted."
                {...describe('keep')}
              >
                <NumberInput min={1} max={365} {...bindNumber('keep')} />
              </Field>
            </div>
          )}
        </div>
      </Section>
    </SettingsForm>
  );
}
