import clsx from 'clsx';
import { CircleAlert, CircleCheck, X } from 'lucide-react';
import { useEffect, useState } from 'react';

interface Toast {
  id: number;
  kind: 'success' | 'error';
  text: string;
}

let nextId = 1;
let show: ((toast: Toast) => void) | undefined;

/** Shows a short message in the corner. Can be called from anywhere. */
export const toast = {
  success: (text: string) => show?.({ id: nextId++, kind: 'success', text }),
  error: (error: unknown) =>
    show?.({
      id: nextId++,
      kind: 'error',
      text: error instanceof Error ? error.message : String(error),
    }),
};

function ToastItem({ item, onClose }: { item: Toast; onClose: () => void }) {
  // biome-ignore lint/correctness/useExhaustiveDependencies: the timer starts once per message.
  useEffect(() => {
    const timer = setTimeout(onClose, item.kind === 'error' ? 8000 : 4000);
    return () => clearTimeout(timer);
  }, []);
  const Icon = item.kind === 'error' ? CircleAlert : CircleCheck;
  return (
    <div className="flex items-start gap-2.5 rounded-card border border-line bg-surface py-2.5 pr-2 pl-3.5 text-sm shadow-high">
      <Icon
        size={18}
        aria-hidden
        className={clsx('mt-px shrink-0', item.kind === 'error' ? 'text-down' : 'text-up')}
      />
      <span className="min-w-0 flex-1 whitespace-pre-line break-words">{item.text}</span>
      <button type="button" aria-label="Dismiss" onClick={onClose} className="p-0.5 text-muted">
        <X size={16} aria-hidden />
      </button>
    </div>
  );
}

/** Place this once in the app. */
export function Toaster() {
  const [items, setItems] = useState<Toast[]>([]);
  useEffect(() => {
    show = (item) => setItems((current) => [...current.slice(-3), item]);
    return () => {
      show = undefined;
    };
  }, []);
  return (
    <div
      role="status"
      aria-live="polite"
      // The popover layer puts messages above open dialogs.
      popover="manual"
      ref={(element) => {
        if (element && items.length > 0) {
          if (element.matches(':popover-open')) element.hidePopover();
          element.showPopover();
        }
      }}
      className="fixed inset-auto right-4 bottom-4 m-0 w-[min(24rem,calc(100vw-2rem))] flex-col gap-2 bg-transparent p-0 text-ink open:flex"
    >
      {items.map((item) => (
        <ToastItem
          key={item.id}
          item={item}
          onClose={() => setItems((current) => current.filter(({ id }) => id !== item.id))}
        />
      ))}
    </div>
  );
}
