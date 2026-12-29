import clsx from 'clsx';
import { Lock } from 'lucide-react';
import { type ComponentProps, createContext, type ReactNode, useContext, useId } from 'react';

interface FieldState {
  id: string;
  describedBy: string | undefined;
  invalid: boolean;
  disabled: boolean;
}

/** Connects a control to the label, help and error of the Field around it. */
const FieldContext = createContext<FieldState | null>(null);

function useFieldProps() {
  const field = useContext(FieldContext);
  if (!field) return {};
  return {
    id: field.id,
    'aria-describedby': field.describedBy,
    'aria-invalid': field.invalid || undefined,
    ...(field.disabled && { disabled: true }),
  };
}

interface FieldProps {
  label: string;
  help?: ReactNode;
  error?: string | undefined;
  /** Set in config.yaml: shows a lock and disables the control. */
  managed?: boolean;
  required?: boolean | undefined;
  className?: string;
  children: ReactNode;
}

export function Field({ label, help, error, managed, required, className, children }: FieldProps) {
  const id = useId();
  const helpId = `${id}-help`;
  const errorId = `${id}-error`;
  const describedBy = clsx(help && helpId, error && errorId) || undefined;
  const state = { id, describedBy, invalid: Boolean(error), disabled: Boolean(managed) };
  return (
    <FieldContext value={state}>
      <div className={clsx('flex min-w-0 flex-col gap-1.5', className)}>
        <label htmlFor={id} className="flex items-center gap-1.5 font-medium text-sm">
          {label}
          {required && <span className="font-normal text-muted">(required)</span>}
          {managed && (
            <span className="inline-flex items-center gap-1 font-normal text-muted text-xs">
              <Lock size={12} aria-hidden /> Set in config.yaml
            </span>
          )}
        </label>
        {children}
        {help && (
          <p id={helpId} className="text-muted text-sm">
            {help}
          </p>
        )}
        {error && (
          <p id={errorId} className="text-down text-sm">
            {error}
          </p>
        )}
      </div>
    </FieldContext>
  );
}

type ValueProps<Element extends 'input' | 'textarea' | 'select'> = Omit<
  ComponentProps<Element>,
  'value' | 'onChange'
> & { value: string; onChange: (value: string) => void };

export function TextInput({ onChange, className, ...props }: ValueProps<'input'>) {
  return (
    <input
      type="text"
      autoComplete="off"
      {...useFieldProps()}
      {...props}
      className={clsx('control', className)}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}

export function TextArea({ onChange, className, ...props }: ValueProps<'textarea'>) {
  return (
    <textarea
      rows={4}
      {...useFieldProps()}
      {...props}
      className={clsx('control', className)}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}

interface NumberInputProps extends Omit<ComponentProps<'input'>, 'value' | 'onChange' | 'type'> {
  value: number | null;
  /** Receives null while the field is empty. */
  onChange: (value: number | null) => void;
}

export function NumberInput({ value, onChange, className, ...props }: NumberInputProps) {
  return (
    <input
      type="number"
      {...useFieldProps()}
      {...props}
      value={value ?? ''}
      className={clsx('control', className)}
      onChange={(event) => {
        const number = event.target.valueAsNumber;
        onChange(Number.isNaN(number) ? null : number);
      }}
    />
  );
}

interface SelectProps<T extends string>
  extends Omit<ComponentProps<'select'>, 'value' | 'onChange' | 'children'> {
  value: T;
  onChange: (value: T) => void;
  options: readonly { value: T; label: string }[];
}

export function Select<T extends string>({
  onChange,
  options,
  className,
  ...props
}: SelectProps<T>) {
  return (
    <select
      {...useFieldProps()}
      {...props}
      className={clsx('control', className)}
      onChange={(event) => onChange(event.target.value as T)}
    >
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}

interface SwitchProps {
  label: string;
  help?: ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
  managed?: boolean;
  disabled?: boolean;
}

export function Switch({ label, help, checked, onChange, managed, disabled }: SwitchProps) {
  const id = useId();
  return (
    <div className="flex items-start gap-3">
      <input
        type="checkbox"
        role="switch"
        id={id}
        checked={checked}
        aria-checked={checked}
        disabled={disabled || managed}
        aria-describedby={help ? `${id}-help` : undefined}
        onChange={(event) => onChange(event.target.checked)}
        className="relative mt-0.5 h-5.5 w-10 shrink-0 cursor-pointer appearance-none rounded-full bg-line-strong transition-colors before:absolute before:top-0.5 before:left-0.5 before:size-4.5 before:rounded-full before:bg-white before:shadow-sm before:transition-transform checked:bg-accent checked:before:translate-x-4.5 disabled:cursor-not-allowed disabled:opacity-60"
      />
      <div className="min-w-0">
        <label htmlFor={id} className="flex items-center gap-1.5 font-medium text-sm">
          {label}
          {managed && <Lock size={12} aria-label="Set in config.yaml" className="text-muted" />}
        </label>
        {help && (
          <p id={`${id}-help`} className="text-muted text-sm">
            {help}
          </p>
        )}
      </div>
    </div>
  );
}
