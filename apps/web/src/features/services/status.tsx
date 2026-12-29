import type { ServiceState } from '@atrium/shared';
import clsx from 'clsx';
import { CircleCheck, CircleX, Clock, type LucideIcon, Minus, Wrench } from 'lucide-react';

interface StateStyle {
  label: string;
  icon: LucideIcon;
  text: string;
}

/** Every state has its own icon and label, so it never depends on color alone. */
export const stateStyles: Record<ServiceState, StateStyle> = {
  up: { label: 'Up', icon: CircleCheck, text: 'text-up' },
  down: { label: 'Down', icon: CircleX, text: 'text-down' },
  pending: { label: 'Waiting for first check', icon: Clock, text: 'text-muted' },
  maintenance: { label: 'Maintenance', icon: Wrench, text: 'text-warn' },
  none: { label: 'Not checked', icon: Minus, text: 'text-muted' },
};

interface StatusProps {
  state: ServiceState;
  /** Hides the label, but keeps it for screen readers. */
  iconOnly?: boolean;
  className?: string;
}

export function Status({ state, iconOnly, className }: StatusProps) {
  const { label, icon: Icon, text } = stateStyles[state];
  return (
    <span
      className={clsx(
        'inline-flex items-center gap-1.5 font-medium text-sm whitespace-nowrap',
        text,
        className,
      )}
    >
      <Icon size={16} aria-hidden className="shrink-0" />
      <span className={clsx(iconOnly && 'sr-only')}>{label}</span>
    </span>
  );
}
