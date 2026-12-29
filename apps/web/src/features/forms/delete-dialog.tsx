import type { ChangeArea } from '@atrium/shared';
import { type ReactNode, useState } from 'react';
import { api } from '../../lib/api.ts';
import { invalidate } from '../../lib/queries.ts';
import { ConfirmDialog } from '../../ui/dialog.tsx';

export interface DeleteRequest {
  /** For example "service" or "page". */
  what: string;
  name: string;
  /** API path of the item. */
  path: string;
  /** The data that has to be loaded again. */
  areas: ChangeArea[];
  /** What happens to related things. */
  consequence: ReactNode;
}

interface DeleteDialogProps extends DeleteRequest {
  onClose: () => void;
}

/** Asks before it deletes one item. */
export function DeleteDialog({ what, name, path, areas, consequence, onClose }: DeleteDialogProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function remove() {
    setBusy(true);
    setError(undefined);
    try {
      await api.delete(path);
      await invalidate(areas);
      onClose();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : String(problem));
      setBusy(false);
    }
  }

  return (
    <ConfirmDialog
      title={`Delete "${name}"?`}
      action={`Delete ${what}`}
      busy={busy}
      error={error}
      onConfirm={remove}
      onClose={onClose}
    >
      {consequence}
    </ConfirmDialog>
  );
}
