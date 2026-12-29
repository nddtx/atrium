import clsx from 'clsx';
import { LoaderCircle, type LucideIcon } from 'lucide-react';
import type { ComponentProps } from 'react';

type Variant = 'primary' | 'secondary' | 'quiet' | 'danger';

const variants: Record<Variant, string> = {
  primary: 'bg-accent text-accent-ink hover:brightness-110',
  secondary: 'border border-line-strong bg-surface hover:bg-raised',
  quiet: 'hover:bg-raised',
  danger: 'border border-down bg-surface text-down hover:bg-down/10',
};

interface ButtonProps extends ComponentProps<'button'> {
  variant?: Variant;
  icon?: LucideIcon;
  /** Shows a spinner and blocks clicks. */
  busy?: boolean;
}

export function Button({
  variant = 'secondary',
  icon: Icon,
  busy = false,
  className,
  children,
  disabled,
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || busy}
      className={clsx(
        'inline-flex min-h-9 items-center justify-center gap-2 rounded-control px-3 py-1.5 font-medium text-sm whitespace-nowrap transition-colors disabled:opacity-60',
        variants[variant],
        className,
      )}
      {...props}
    >
      {busy ? (
        <LoaderCircle size={16} className="animate-spin" aria-hidden />
      ) : (
        Icon && <Icon size={16} aria-hidden />
      )}
      {children}
    </button>
  );
}

interface IconButtonProps extends Omit<ComponentProps<'button'>, 'aria-label' | 'children'> {
  icon: LucideIcon;
  /** Read by screen readers and shown as a tooltip. */
  label: string;
}

export function IconButton({ icon: Icon, label, className, ...props }: IconButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={clsx(
        'inline-flex size-9 shrink-0 items-center justify-center rounded-control text-muted transition-colors hover:bg-raised hover:text-ink disabled:opacity-50',
        className,
      )}
      {...props}
    >
      <Icon size={18} aria-hidden />
    </button>
  );
}
