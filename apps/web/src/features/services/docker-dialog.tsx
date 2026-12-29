import type { DockerContainer } from '@atrium/shared';
import { useState } from 'react';
import { api } from '../../lib/api.ts';
import { invalidate, useDockerContainers } from '../../lib/queries.ts';
import { AppIcon } from '../../ui/app-icon.tsx';
import { Button } from '../../ui/button.tsx';
import { Dialog } from '../../ui/dialog.tsx';
import { Badge, Notice, Spinner } from '../../ui/feedback.tsx';
import { toast } from '../../ui/toast.tsx';
import { newCheck } from './check-fields.tsx';

/** Adds services for running containers. Only works when Docker discovery is turned on. */
export function DockerDialog({ onClose }: { onClose: () => void }) {
  const { data, error, isFetching } = useDockerContainers();
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const containers = data?.containers ?? [];

  function toggle(id: string): void {
    const next = new Set(selected);
    if (!next.delete(id)) next.add(id);
    setSelected(next);
  }

  async function addSelected() {
    setBusy(true);
    try {
      for (const { id, suggestion } of containers) {
        if (!selected.has(id)) continue;
        const check = newCheck(suggestion.url ? 'http' : 'none');
        await api.post('/services', { ...suggestion, check });
      }
      toast.success(selected.size === 1 ? 'Service added' : `${selected.size} services added`);
      onClose();
    } catch (problem) {
      toast.error(problem);
    } finally {
      await invalidate(['services']);
      setBusy(false);
    }
  }

  return (
    <Dialog
      title="Add from Docker"
      description="Choose the containers to add. You can change every service afterwards."
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            busy={busy}
            disabled={selected.size === 0}
            onClick={addSelected}
          >
            Add selected
          </Button>
        </>
      }
    >
      {error && <Notice tone="error">{error.message}</Notice>}
      {!data && isFetching && <Spinner label="Asking Docker" />}
      {data && !data.enabled && (
        <Notice title="Docker discovery is off">
          Set ATRIUM_DOCKER_SOCKET or ATRIUM_DOCKER_URL to turn it on. Access to the Docker socket
          is powerful, so read docs/docker-discovery.md first.
        </Notice>
      )}
      {data?.enabled && containers.length === 0 && <Notice>No running containers found.</Notice>}
      <ul className="flex flex-col gap-1">
        {containers.map((container) => (
          <ContainerRow
            key={container.id}
            container={container}
            checked={selected.has(container.id)}
            onToggle={() => toggle(container.id)}
          />
        ))}
      </ul>
    </Dialog>
  );
}

interface ContainerRowProps {
  container: DockerContainer;
  checked: boolean;
  onToggle: () => void;
}

function ContainerRow({ container, checked, onToggle }: ContainerRowProps) {
  const { suggestion, alreadyAdded, image } = container;
  return (
    <li>
      <label className="flex items-center gap-3 rounded-control px-2 py-2 hover:bg-raised">
        <input
          type="checkbox"
          className="size-4 accent-accent"
          checked={checked}
          disabled={alreadyAdded}
          onChange={onToggle}
        />
        <AppIcon icon={suggestion.icon} name={suggestion.name} className="size-7" />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">{suggestion.name}</span>
          <span className="block truncate text-muted text-sm">{suggestion.url || image}</span>
        </span>
        {alreadyAdded && <Badge>Already added</Badge>}
      </label>
    </li>
  );
}
