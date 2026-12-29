import { useQuery } from '@tanstack/react-query';
import { Search, Upload } from 'lucide-react';
import { useDeferredValue, useRef, useState } from 'react';
import { api } from '../../lib/api.ts';
import { AppIcon } from '../../ui/app-icon.tsx';
import { Button } from '../../ui/button.tsx';
import { Dialog } from '../../ui/dialog.tsx';
import { Spinner } from '../../ui/feedback.tsx';
import { Field, TextInput } from '../../ui/field.tsx';
import { toast } from '../../ui/toast.tsx';

interface IconFieldProps {
  value: string;
  onChange: (icon: string) => void;
  /** The name of the item, used for the first search. */
  name: string;
  error?: string | undefined;
}

/** A field for an icon reference, with a search dialog and an upload button. */
export function IconField({ value, onChange, name, error }: IconFieldProps) {
  const [searching, setSearching] = useState(false);
  return (
    <Field label="Icon" error={error}>
      <div className="flex items-center gap-2">
        <AppIcon icon={value} name={name} className="size-9" />
        <TextInput
          value={value}
          onChange={onChange}
          placeholder="di:jellyfin, an address, or an emoji"
        />
        <Button icon={Search} onClick={() => setSearching(true)}>
          Browse
        </Button>
      </div>
      {searching && (
        <IconSearchDialog
          initialQuery={name}
          onClose={() => setSearching(false)}
          onSelect={(icon) => {
            onChange(icon);
            setSearching(false);
          }}
        />
      )}
    </Field>
  );
}

interface IconSearchDialogProps {
  initialQuery: string;
  onSelect: (icon: string) => void;
  onClose: () => void;
}

function IconSearchDialog({ initialQuery, onSelect, onClose }: IconSearchDialogProps) {
  const [query, setQuery] = useState(initialQuery);
  const [uploading, setUploading] = useState(false);
  const deferredQuery = useDeferredValue(query.trim());
  const fileRef = useRef<HTMLInputElement>(null);
  const results = useQuery({
    queryKey: ['icon-search', deferredQuery],
    queryFn: () =>
      api.get<{ icon: string; label: string }[]>(
        `/icons/search?q=${encodeURIComponent(deferredQuery)}`,
      ),
    placeholderData: (previous) => previous,
  });

  async function upload(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    try {
      onSelect((await api.upload<{ icon: string }>('/icons/upload', file)).icon);
    } catch (error) {
      toast.error(error);
    } finally {
      setUploading(false);
    }
  }

  return (
    <Dialog
      title="Choose an icon"
      description="Dashboard Icons have colors. Simple Icons and Lucide follow the text color."
      onClose={onClose}
      footer={
        <>
          <input
            ref={fileRef}
            type="file"
            hidden
            aria-label="Icon file"
            accept="image/svg+xml,image/png,image/jpeg,image/webp,image/gif,image/x-icon"
            onChange={(event) => upload(event.target.files?.[0])}
          />
          <Button icon={Upload} busy={uploading} onClick={() => fileRef.current?.click()}>
            Upload an image
          </Button>
        </>
      }
    >
      <TextInput
        type="search"
        aria-label="Search icons"
        placeholder="Search icons"
        value={query}
        onChange={setQuery}
        autoFocus
      />
      <div className="min-h-64">
        {results.isPending && deferredQuery && <Spinner label="Searching" />}
        {results.data?.length === 0 && (
          <p className="py-8 text-center text-muted text-sm">
            {deferredQuery ? 'No icon matches this search.' : 'Type a name to search.'}
          </p>
        )}
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(5.5rem,1fr))] gap-1">
          {results.data?.map(({ icon, label }) => (
            <li key={icon}>
              <button
                type="button"
                title={icon}
                onClick={() => onSelect(icon)}
                className="flex w-full flex-col items-center gap-1.5 rounded-control p-2 text-center hover:bg-raised"
              >
                <AppIcon icon={icon} name={label} className="size-8" />
                <span className="line-clamp-2 text-muted text-xs leading-tight">{label}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </Dialog>
  );
}
