import { type FieldDescriptor, SECRET_MASK } from '@atrium/shared';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { useBookmarkGroups, useServices } from '../../lib/queries.ts';
import { Button, IconButton } from '../../ui/button.tsx';
import { Field, NumberInput, Select, Switch, TextArea, TextInput } from '../../ui/field.tsx';
import { BookmarkGroupDialog } from '../bookmarks/bookmark-group-dialog.tsx';
import { ServiceFormDialog } from '../services/service-form-dialog.tsx';
import { timeZoneOptions } from './time-zones.ts';

type Config = Record<string, unknown>;

interface ConfigFieldsProps {
  fields: readonly FieldDescriptor[];
  value: Config;
  onChange: (value: Config) => void;
  errors: Record<string, string>;
  /** Prefix of the error keys, for example "config.". */
  errorPrefix: string;
}

const timeZones = timeZoneOptions("Visitor's time zone");

function isVisible(field: FieldDescriptor, config: Config): boolean {
  return !field.visibleWhen || field.visibleWhen.in.includes(config[field.visibleWhen.key]);
}

/** Renders the settings form of a card or channel from its field descriptions. */
export function ConfigFields({ fields, value, onChange, errors, errorPrefix }: ConfigFieldsProps) {
  return fields
    .filter((field) => isVisible(field, value))
    .map((field) => (
      <ConfigField
        key={field.key}
        field={field}
        value={value[field.key]}
        onChange={(next) => onChange({ ...value, [field.key]: next })}
        errors={errors}
        path={`${errorPrefix}${field.key}`}
      />
    ));
}

interface ConfigFieldProps {
  field: FieldDescriptor;
  value: unknown;
  onChange: (value: unknown) => void;
  errors: Record<string, string>;
  path: string;
}

function ConfigField({ field, value, onChange, errors, path }: ConfigFieldProps) {
  if (field.type === 'switch') {
    return (
      <Switch label={field.label} help={field.help} checked={value === true} onChange={onChange} />
    );
  }
  if (field.type === 'list') {
    return <ListField {...{ field, value, onChange, errors, path }} />;
  }
  return (
    <Field label={field.label} help={field.help} required={field.required} error={errors[path]}>
      <Control field={field} value={value} onChange={onChange} />
    </Field>
  );
}

function Control({ field, value, onChange }: Omit<ConfigFieldProps, 'errors' | 'path'>) {
  const text = String(value ?? '');
  const placeholder = field.placeholder;
  if (field.secret) return <SecretControl {...{ field, value, onChange }} />;
  switch (field.type) {
    case 'textarea':
      return <TextArea value={text} onChange={onChange} placeholder={placeholder} rows={6} />;
    case 'code':
      return (
        <TextArea
          value={text}
          onChange={onChange}
          rows={8}
          spellCheck={false}
          className="font-mono text-sm"
        />
      );
    case 'number':
      return (
        <NumberInput
          value={typeof value === 'number' ? value : null}
          onChange={onChange}
          min={field.min}
          max={field.max}
          step={field.step ?? 1}
        />
      );
    case 'select':
      return <Select value={text} onChange={onChange} options={field.options ?? []} />;
    case 'time-zone':
      return <Select value={text} onChange={onChange} options={timeZones} />;
    case 'service':
      return <ServiceSelect value={text} onChange={onChange} />;
    case 'service-group':
      return <ServiceGroupSelect value={text} onChange={onChange} />;
    case 'bookmark-group':
      return <BookmarkGroupSelect value={text} onChange={onChange} />;
    default:
      return (
        <TextInput
          type={field.type === 'url' ? 'url' : 'text'}
          value={text}
          onChange={onChange}
          placeholder={placeholder}
        />
      );
  }
}

/** A stored secret is never shown. The user can keep it, or start typing a new one. */
function SecretControl({ field, value, onChange }: Omit<ConfigFieldProps, 'errors' | 'path'>) {
  if (value === SECRET_MASK) {
    return (
      <div className="flex gap-2">
        <TextInput value="Saved and encrypted" onChange={() => {}} disabled />
        <Button onClick={() => onChange('')}>Replace</Button>
      </div>
    );
  }
  const text = String(value ?? '');
  if (field.type === 'textarea') {
    return (
      <TextArea
        value={text}
        onChange={onChange}
        placeholder={field.placeholder}
        rows={3}
        spellCheck={false}
        className="font-mono text-sm"
      />
    );
  }
  return <TextInput type="password" autoComplete="new-password" value={text} onChange={onChange} />;
}

interface SelectControlProps {
  value: string;
  onChange: (value: string) => void;
}

/** A select with a button next to it that creates a new item. */
function SelectOrCreate({ children, onCreate }: { children: ReactNode; onCreate: () => void }) {
  return (
    <div className="flex gap-2">
      {children}
      <Button icon={Plus} onClick={onCreate}>
        New
      </Button>
    </div>
  );
}

function ServiceSelect(props: SelectControlProps) {
  const [creating, setCreating] = useState(false);
  const services = useServices().data ?? [];
  const options = services.map((service) => ({ value: service.id, label: service.name }));
  return (
    <SelectOrCreate onCreate={() => setCreating(true)}>
      <Select {...props} options={[{ value: '', label: 'Choose a service' }, ...options]} />
      {creating && (
        <ServiceFormDialog onClose={() => setCreating(false)} onSaved={props.onChange} />
      )}
    </SelectOrCreate>
  );
}

function ServiceGroupSelect(props: SelectControlProps) {
  const groups = new Set((useServices().data ?? []).map((service) => service.group));
  // Keep the current value selectable, even if no service uses the group any more.
  groups.add(props.value);
  groups.delete('');
  const options = [...groups].sort().map((group) => ({ value: group, label: group }));
  return <Select {...props} options={[{ value: '', label: 'All services' }, ...options]} />;
}

function BookmarkGroupSelect(props: SelectControlProps) {
  const [creating, setCreating] = useState(false);
  const groups = useBookmarkGroups().data ?? [];
  const options = groups.map((group) => ({ value: group.id, label: group.name }));
  return (
    <SelectOrCreate onCreate={() => setCreating(true)}>
      <Select {...props} options={[{ value: '', label: 'Favorites' }, ...options]} />
      {creating && (
        <BookmarkGroupDialog onClose={() => setCreating(false)} onSaved={props.onChange} />
      )}
    </SelectOrCreate>
  );
}

function ListField({ field, value, onChange, errors, path }: ConfigFieldProps) {
  const entries = Array.isArray(value) ? (value as Config[]) : [];
  const itemFields = field.fields ?? [];
  const move = (from: number, to: number) => {
    const next = [...entries];
    const [entry] = next.splice(from, 1);
    if (entry) next.splice(to, 0, entry);
    onChange(next);
  };
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1.5 font-medium text-sm">{field.label}</legend>
      {entries.map((entry, index) => (
        <div
          // biome-ignore lint/suspicious/noArrayIndexKey: entries have no id, and all inputs are controlled.
          key={index}
          className="flex items-start gap-2 rounded-control border border-line bg-raised p-3"
        >
          <div className="grid min-w-0 flex-1 gap-3 sm:grid-cols-[1fr_2fr]">
            <ConfigFields
              fields={itemFields}
              value={entry}
              onChange={(next) => onChange(entries.with(index, next))}
              errors={errors}
              errorPrefix={`${path}.${index}.`}
            />
          </div>
          <div className="flex flex-col">
            <IconButton
              icon={ArrowUp}
              label={`Move entry ${index + 1} up`}
              disabled={index === 0}
              onClick={() => move(index, index - 1)}
            />
            <IconButton
              icon={ArrowDown}
              label={`Move entry ${index + 1} down`}
              disabled={index === entries.length - 1}
              onClick={() => move(index, index + 1)}
            />
            <IconButton
              icon={Trash2}
              label={`Remove entry ${index + 1}`}
              onClick={() => onChange(entries.toSpliced(index, 1))}
            />
          </div>
        </div>
      ))}
      {errors[path] && <p className="text-down text-sm">{errors[path]}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <Button
          icon={Plus}
          onClick={() =>
            onChange([...entries, Object.fromEntries(itemFields.map((item) => [item.key, '']))])
          }
        >
          Add
        </Button>
        {field.help && <p className="text-muted text-sm">{field.help}</p>}
      </div>
    </fieldset>
  );
}
