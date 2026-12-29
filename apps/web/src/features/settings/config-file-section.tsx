import type { ImportSummary } from '@atrium/shared';
import { Download, FileUp } from 'lucide-react';
import { useRef, useState } from 'react';
import { api } from '../../lib/api.ts';
import { formatDateTime } from '../../lib/format.ts';
import { queryClient, useConfigStatus } from '../../lib/queries.ts';
import { Button } from '../../ui/button.tsx';
import { Dialog } from '../../ui/dialog.tsx';
import { Notice } from '../../ui/feedback.tsx';
import { Field, Switch, TextArea } from '../../ui/field.tsx';
import { Segmented } from '../../ui/segmented.tsx';
import { toast } from '../../ui/toast.tsx';
import { FormError } from '../forms/form-error.tsx';
import { useForm } from '../forms/use-form.ts';
import { Section } from './section.tsx';

export function ConfigFileSection() {
  const [includeSecrets, setIncludeSecrets] = useState(false);
  const [importing, setImporting] = useState(false);
  return (
    <>
      <FileStatus />
      <Section
        title="Export and import"
        description="Move the configuration to another instance, or keep it in version control. Uptime history and passwords of users are not included."
      >
        <div className="flex flex-col items-start gap-4">
          <Switch
            label="Include secrets"
            help="Adds passwords and tokens of channels and cards as readable text."
            checked={includeSecrets}
            onChange={setIncludeSecrets}
          />
          <div className="flex flex-wrap gap-2">
            <a
              href={`/api/config/export${includeSecrets ? '?secrets=true' : ''}`}
              download
              className="inline-flex min-h-9 items-center gap-2 rounded-control border border-line-strong px-3 py-1.5 font-medium text-sm hover:bg-raised"
            >
              <Download size={16} aria-hidden /> Export as YAML
            </a>
            <Button icon={FileUp} onClick={() => setImporting(true)}>
              Import YAML
            </Button>
          </div>
        </div>
      </Section>
      {importing && <ImportDialog onClose={() => setImporting(false)} />}
    </>
  );
}

function FileStatus() {
  const { data: status, refetch } = useConfigStatus();
  const [busy, setBusy] = useState(false);
  if (!status) return null;

  async function run(path: string, done: string) {
    setBusy(true);
    try {
      await api.post(path);
      await refetch();
      await queryClient.invalidateQueries();
      toast.success(done);
    } catch (error) {
      toast.error(error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Section
      title="Configuration file"
      description="Everything in config.yaml is loaded at the start and again after every change. The UI shows those items with a lock."
      actions={
        <Button busy={busy} onClick={() => run('/config/reload', 'Configuration file checked')}>
          Check now
        </Button>
      }
    >
      <div className="flex flex-col items-start gap-3 text-sm">
        <p>
          <code className="rounded bg-raised px-1.5 py-0.5 font-mono">{status.path}</code>{' '}
          {status.exists ? 'exists' : 'does not exist'}
          {status.loadedAt !== null && `, last loaded ${formatDateTime(status.loadedAt)}`}.
        </p>
        {status.errors.length > 0 && (
          <Notice tone="error" title="The file has problems, so the last working version is used">
            <ul className="list-disc pl-4">
              {status.errors.map((error) => (
                <li key={error} className="whitespace-pre-wrap">
                  {error}
                </li>
              ))}
            </ul>
          </Notice>
        )}
        {!status.exists && status.loadedAt !== null && (
          <Notice title="The file is gone, but its items are still here">
            <p className="mb-2">You can make them editable in the UI.</p>
            <Button
              busy={busy}
              onClick={() => run('/config/detach', 'You can edit all items in the UI now')}
            >
              Unlock the items
            </Button>
          </Notice>
        )}
      </div>
    </Section>
  );
}

const areaLabels: Record<string, string> = {
  settings: 'Settings',
  services: 'Services',
  bookmarks: 'Bookmark groups',
  pages: 'Pages',
  channels: 'Notification channels',
  alertRules: 'Alert rules',
  maintenance: 'Maintenance windows',
  users: 'Users',
};

/** Two steps: the preview lists the changes, and only the second button makes them. */
function ImportDialog({ onClose }: { onClose: () => void }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<ImportSummary>();
  const form = useForm({ yaml: '', mode: 'merge' as 'merge' | 'replace' }, async (values) => {
    if (!preview) {
      setPreview(await api.post<ImportSummary>('/config/import', { ...values, dryRun: true }));
      return;
    }
    await api.post('/config/import', values);
    await queryClient.invalidateQueries();
    toast.success('Configuration imported');
    onClose();
  });
  const { values, set } = form;
  const change: typeof set = (key, value) => {
    set(key, value);
    setPreview(undefined);
  };
  const changes = Object.entries(preview?.counts ?? {}).filter(
    ([, count]) => count.created + count.updated + count.removed > 0,
  );

  return (
    <Dialog
      title="Import YAML"
      size="large"
      onClose={onClose}
      onSubmit={form.submit}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            type="submit"
            variant="primary"
            busy={form.busy}
            disabled={!values.yaml.trim() || (preview !== undefined && changes.length === 0)}
          >
            {preview ? 'Import' : 'Preview changes'}
          </Button>
        </>
      }
    >
      <Segmented
        label="Mode"
        value={values.mode}
        onChange={(mode) => change('mode', mode)}
        options={[
          { value: 'merge', label: 'Add and update' },
          { value: 'replace', label: 'Replace everything' },
        ]}
      />
      <p className="text-muted text-sm">
        {values.mode === 'merge'
          ? 'Items with the same id are updated. Everything else stays.'
          : 'Items that are not in the file are deleted. Users and items from config.yaml always stay.'}
      </p>
      <Field label="YAML">
        <TextArea
          rows={12}
          spellCheck={false}
          className="font-mono text-sm"
          value={values.yaml}
          onChange={(yaml) => change('yaml', yaml)}
        />
      </Field>
      <input
        ref={fileRef}
        type="file"
        hidden
        accept=".yaml,.yml"
        aria-label="YAML file"
        onChange={async (event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) change('yaml', await file.text());
        }}
      />
      <Button className="self-start" onClick={() => fileRef.current?.click()}>
        Choose a file
      </Button>
      {preview && (
        <Notice title={changes.length > 0 ? 'This import will' : 'This import changes nothing'}>
          <ul>
            {changes.map(([area, count]) => (
              <li key={area}>
                {areaLabels[area] ?? area}: add {count.created}, update {count.updated}, delete{' '}
                {count.removed}
              </li>
            ))}
          </ul>
          {preview.warnings.map((warning) => (
            <p key={warning} className="mt-1 text-warn">
              {warning}
            </p>
          ))}
        </Notice>
      )}
      <FormError message={form.message} />
    </Dialog>
  );
}
