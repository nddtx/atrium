import clsx from 'clsx';
import { CircleAlert, Info, LoaderCircle, Lock, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

export function Spinner({ label = 'Loading' }: { label?: string }) {
  return (
    <div role="status" className="flex items-center justify-center gap-2 p-6 text-muted text-sm">
      <LoaderCircle size={18} className="animate-spin" aria-hidden />
      {label}
    </div>
  );
}

interface NoticeProps {
  tone?: 'info' | 'warning' | 'error';
  title?: string;
  children: ReactNode;
}

const tones = {
  info: { icon: Info, className: 'border-line bg-raised' },
  warning: { icon: CircleAlert, className: 'border-warn-fill bg-warn-fill/10' },
  error: { icon: CircleAlert, className: 'border-down-fill bg-down-fill/10' },
};

export function Notice({ tone = 'info', title, children }: NoticeProps) {
  const { icon: Icon, className } = tones[tone];
  return (
    <div className={clsx('flex gap-2.5 rounded-control border px-3.5 py-2.5 text-sm', className)}>
      <Icon size={18} className="mt-px shrink-0" aria-hidden />
      <div className="min-w-0 space-y-1 break-words">
        {title && <p className="font-semibold">{title}</p>}
        <div>{children}</div>
      </div>
    </div>
  );
}

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}

export function EmptyState({ icon: Icon, title, children, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
      <Icon size={28} className="text-muted" aria-hidden />
      <p className="font-semibold">{title}</p>
      {children && <p className="max-w-md text-muted text-sm">{children}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function Badge({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span
      className={clsx(
        'inline-flex items-center gap-1 rounded-full bg-raised px-2 py-0.5 text-muted text-xs whitespace-nowrap',
        className,
      )}
    >
      {children}
    </span>
  );
}

/** Marks items that config.yaml defines. */
export function FileBadge() {
  return (
    <Badge>
      <Lock size={11} aria-hidden /> config.yaml
    </Badge>
  );
}
