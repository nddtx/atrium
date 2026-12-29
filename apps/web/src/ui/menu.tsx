import clsx from 'clsx';
import type { LucideIcon } from 'lucide-react';
import { type KeyboardEvent, type ReactNode, useEffect, useId, useRef, useState } from 'react';

export interface MenuItem {
  label: string;
  icon?: LucideIcon;
  onSelect: () => void;
  danger?: boolean;
  /** Marks the current choice in a list of options. */
  checked?: boolean;
}

interface MenuProps {
  /** Describes the button for screen readers. */
  label: string;
  trigger: ReactNode;
  items: MenuItem[];
  header?: ReactNode;
  className?: string;
}

/** A button that opens a list of actions. Arrow keys, Home, End and Escape work as expected. */
export function Menu({ label, trigger, items, header, className }: MenuProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  const entries = () => [
    ...(listRef.current?.querySelectorAll<HTMLElement>('[role^="menuitem"]') ?? []),
  ];

  useEffect(() => {
    if (!open) return;
    listRef.current?.querySelector<HTMLElement>('[role^="menuitem"]')?.focus();
    const closeOutside = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', closeOutside);
    return () => document.removeEventListener('pointerdown', closeOutside);
  }, [open]);

  function onKeyDown(event: KeyboardEvent): void {
    const list = entries();
    const index = list.indexOf(document.activeElement as HTMLElement);
    const targets: Record<string, number> = {
      ArrowDown: (index + 1) % list.length,
      ArrowUp: (index - 1 + list.length) % list.length,
      Home: 0,
      End: list.length - 1,
    };
    const target = targets[event.key];
    if (target !== undefined) {
      event.preventDefault();
      list[target]?.focus();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      buttonRef.current?.focus();
    } else if (event.key === 'Tab') {
      setOpen(false);
    }
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={label}
        title={label}
        onClick={() => setOpen(!open)}
        className={className}
      >
        {trigger}
      </button>
      {open && (
        <div
          ref={listRef}
          id={menuId}
          role="menu"
          aria-label={label}
          tabIndex={-1}
          onKeyDown={onKeyDown}
          className="absolute top-full right-0 z-30 mt-1.5 min-w-48 rounded-card border border-line bg-surface p-1.5 shadow-high"
        >
          {header && <div className="px-2.5 pt-1.5 pb-2 text-sm">{header}</div>}
          {items.map(({ label: text, icon: Icon, onSelect, danger, checked }) => (
            <button
              key={text}
              type="button"
              {...(checked === undefined
                ? { role: 'menuitem' }
                : { role: 'menuitemradio', 'aria-checked': checked })}
              tabIndex={-1}
              onClick={() => {
                setOpen(false);
                buttonRef.current?.focus();
                onSelect();
              }}
              className={clsx(
                'flex w-full items-center gap-2.5 rounded-control px-2.5 py-1.5 text-left text-sm hover:bg-raised focus-visible:bg-raised',
                danger && 'text-down',
                checked && 'font-semibold text-accent-text',
              )}
            >
              {Icon && <Icon size={16} aria-hidden />}
              {text}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
