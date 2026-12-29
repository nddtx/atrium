import clsx from 'clsx';
import { X } from 'lucide-react';
import { type FormEvent, type ReactNode, useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Button, IconButton } from './button.tsx';

interface DialogProps {
  title: string;
  description?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'small' | 'medium' | 'large';
  /** Wraps content and footer in a form, so Enter submits. */
  onSubmit?: () => void;
}

const widths = { small: 'max-w-md', medium: 'max-w-xl', large: 'max-w-3xl' };

/**
 * A modal dialog. Render it while it is open. The native element keeps the focus inside, closes on
 * Escape and returns the focus afterwards.
 *
 * It is placed at the end of the document. A dialog that opens from the form of another dialog would
 * otherwise be a form inside a form, and browsers do not handle a submit there.
 */
export function Dialog({
  title,
  description,
  onClose,
  children,
  footer,
  size = 'medium',
  onSubmit,
}: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  /** A drag that starts inside and ends on the backdrop must not close the dialog. */
  const pressedBackdrop = useRef(false);

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    // The browser would choose the close button. A form is easier to use from its first field.
    dialog?.querySelector<HTMLElement>('input:not([hidden]), textarea, select')?.focus();
    return () => dialog?.close();
  }, []);

  const body = (
    <>
      <div className="scroll-area flex flex-1 flex-col gap-4 px-5 py-4">{children}</div>
      {footer && (
        <div className="flex flex-wrap items-center justify-end gap-2 border-line border-t px-5 py-3">
          {footer}
        </div>
      )}
    </>
  );

  return createPortal(
    // biome-ignore lint/a11y/useKeyWithClickEvents: Escape closes the dialog already.
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(event) => {
        // A nested dialog reports its own cancel event here too.
        if (event.target !== ref.current) return;
        event.preventDefault();
        onClose();
      }}
      onMouseDown={(event) => {
        pressedBackdrop.current = event.target === ref.current;
      }}
      onClick={(event) => {
        if (event.target === ref.current && pressedBackdrop.current) onClose();
      }}
      className={clsx(
        'm-auto max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] overflow-hidden rounded-card border border-line bg-surface text-ink shadow-high',
        widths[size],
      )}
    >
      <div className="flex max-h-[calc(100dvh-2rem)] flex-col">
        <div className="flex items-start gap-3 border-line border-b px-5 py-3">
          <div className="min-w-0 flex-1 py-1">
            <h2 id={titleId} className="font-semibold text-lg leading-tight">
              {title}
            </h2>
            {description && <p className="mt-1 text-muted text-sm">{description}</p>}
          </div>
          <IconButton icon={X} label="Close" onClick={onClose} className="-mr-2" />
        </div>
        {onSubmit ? (
          <form
            noValidate
            className="flex min-h-0 flex-1 flex-col"
            onSubmit={(event: FormEvent) => {
              event.preventDefault();
              // React events also reach the dialog that opened this one.
              event.stopPropagation();
              onSubmit();
            }}
          >
            {body}
          </form>
        ) : (
          body
        )}
      </div>
    </dialog>,
    document.body,
  );
}

interface ConfirmDialogProps {
  title: string;
  children: ReactNode;
  /** The verb on the button, for example "Delete service". */
  action: string;
  busy?: boolean;
  error?: string | undefined;
  onConfirm: () => void;
  onClose: () => void;
}

export function ConfirmDialog({
  title,
  children,
  action,
  busy,
  error,
  onConfirm,
  onClose,
}: ConfirmDialogProps) {
  return (
    <Dialog
      title={title}
      size="small"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="danger" busy={busy ?? false} onClick={onConfirm}>
            {action}
          </Button>
        </>
      }
    >
      <div className="text-sm">{children}</div>
      {error && <p className="text-down text-sm">{error}</p>}
    </Dialog>
  );
}
