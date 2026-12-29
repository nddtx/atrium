import type { Bookmark, BookmarkGroupInput, BookmarkGroupView } from '@atrium/shared';
import clsx from 'clsx';
import { ArrowDown, ArrowUp, Pencil, Plus, Star, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { api } from '../../lib/api.ts';
import { invalidate } from '../../lib/queries.ts';
import { AppIcon } from '../../ui/app-icon.tsx';
import { Button, IconButton } from '../../ui/button.tsx';
import { Dialog } from '../../ui/dialog.tsx';
import { Field, Switch, TextInput } from '../../ui/field.tsx';
import { FormError } from '../forms/form-error.tsx';
import { useForm } from '../forms/use-form.ts';
import { IconField } from '../icons/icon-picker.tsx';

interface BookmarkGroupDialogProps {
  /** The group to change. Without it, the dialog adds a new one. */
  group?: BookmarkGroupView | undefined;
  onClose: () => void;
  onSaved?: (id: string) => void;
}

export function BookmarkGroupDialog({ group, onClose, onSaved }: BookmarkGroupDialogProps) {
  /** The index of the link in the second dialog. "new" adds one. */
  const [editing, setEditing] = useState<number | 'new' | null>(null);
  const form = useForm<BookmarkGroupInput>(
    { name: group?.name ?? '', icon: group?.icon ?? '', links: group?.links ?? [] },
    async (values) => {
      const { id } = group
        ? await api.patch<{ id: string }>(`/bookmark-groups/${group.id}`, values)
        : await api.post<{ id: string }>('/bookmark-groups', values);
      await invalidate(['bookmarks']);
      onClose();
      onSaved?.(id);
    },
  );
  const { values, set, errors } = form;
  const setLinks = (links: Bookmark[]) => set('links', links);

  function move(from: number, to: number): void {
    const links = [...values.links];
    const [link] = links.splice(from, 1);
    if (link) links.splice(to, 0, link);
    setLinks(links);
  }

  return (
    <Dialog
      title={group ? 'Edit bookmark group' : 'New bookmark group'}
      onClose={onClose}
      onSubmit={form.submit}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" busy={form.busy}>
            {group ? 'Save group' : 'Add group'}
          </Button>
        </>
      }
    >
      <Field label="Name" required error={errors.name}>
        <TextInput autoFocus value={values.name} onChange={(value) => set('name', value)} />
      </Field>
      <IconField
        value={values.icon}
        name={values.name}
        onChange={(value) => set('icon', value)}
        error={errors.icon}
      />
      <section aria-label="Links" className="flex flex-col gap-2">
        <h3 className="font-medium text-sm">Links</h3>
        <ul className="flex flex-col">
          {values.links.map((link, index) => (
            <li
              // biome-ignore lint/suspicious/noArrayIndexKey: links have no id, and rows hold no state.
              key={index}
              className="flex items-center gap-2.5 border-line border-t py-1 first:border-t-0"
            >
              <AppIcon icon={link.icon} name={link.name} className="size-5" />
              <span className="min-w-0 flex-1 truncate text-sm">{link.name}</span>
              <IconButton
                icon={Star}
                label={`${link.name} is a favorite`}
                aria-pressed={link.favorite}
                className={clsx(link.favorite && 'text-warn [&_svg]:fill-current')}
                onClick={() =>
                  setLinks(values.links.with(index, { ...link, favorite: !link.favorite }))
                }
              />
              <IconButton
                icon={ArrowUp}
                label={`Move ${link.name} up`}
                disabled={index === 0}
                onClick={() => move(index, index - 1)}
              />
              <IconButton
                icon={ArrowDown}
                label={`Move ${link.name} down`}
                disabled={index === values.links.length - 1}
                onClick={() => move(index, index + 1)}
              />
              <IconButton
                icon={Pencil}
                label={`Edit ${link.name}`}
                onClick={() => setEditing(index)}
              />
              <IconButton
                icon={Trash2}
                label={`Remove ${link.name}`}
                onClick={() => setLinks(values.links.toSpliced(index, 1))}
              />
            </li>
          ))}
        </ul>
        <Button icon={Plus} className="self-start" onClick={() => setEditing('new')}>
          Add link
        </Button>
      </section>
      <FormError message={form.message} />
      {editing !== null && (
        <LinkDialog
          link={editing === 'new' ? undefined : values.links[editing]}
          onClose={() => setEditing(null)}
          onSave={(link) => {
            setLinks(
              editing === 'new' ? [...values.links, link] : values.links.with(editing, link),
            );
            setEditing(null);
          }}
        />
      )}
    </Dialog>
  );
}

interface LinkDialogProps {
  link: Bookmark | undefined;
  onSave: (link: Bookmark) => void;
  onClose: () => void;
}

function LinkDialog({ link, onSave, onClose }: LinkDialogProps) {
  const [values, setValues] = useState<Bookmark>(
    link ?? { name: '', url: '', icon: '', description: '', favorite: false },
  );
  const [checked, setChecked] = useState(false);
  const set = (change: Partial<Bookmark>) => setValues({ ...values, ...change });
  // The server validates everything when the group is saved. This only catches empty fields early.
  const nameError = checked && !values.name.trim() ? 'Enter a name' : undefined;
  const urlError =
    checked && !URL.canParse(values.url)
      ? 'Enter a full address, for example https://example.com'
      : undefined;

  return (
    <Dialog
      title={link ? 'Edit link' : 'New link'}
      size="small"
      onClose={onClose}
      onSubmit={() => {
        setChecked(true);
        if (values.name.trim() && URL.canParse(values.url)) onSave(values);
      }}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary">
            {link ? 'Apply' : 'Add link'}
          </Button>
        </>
      }
    >
      <Field label="Name" required error={nameError}>
        <TextInput autoFocus value={values.name} onChange={(name) => set({ name })} />
      </Field>
      <Field label="Address" required error={urlError}>
        <TextInput
          type="url"
          placeholder="https://example.com"
          value={values.url}
          onChange={(url) => set({ url })}
        />
      </Field>
      <IconField value={values.icon} name={values.name} onChange={(icon) => set({ icon })} />
      <Field label="Description">
        <TextInput value={values.description} onChange={(description) => set({ description })} />
      </Field>
      <Switch
        label="Favorite"
        help="Shown on cards that collect favorites, and first in the search."
        checked={values.favorite}
        onChange={(favorite) => set({ favorite })}
      />
    </Dialog>
  );
}
