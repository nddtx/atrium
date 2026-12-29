import { getWidgetDefinition, type WidgetView } from '@atrium/shared';
import clsx from 'clsx';
import { Copy, GripVertical, Settings2, Trash2 } from 'lucide-react';
import type { KeyboardEvent } from 'react';
import { api } from '../../lib/api.ts';
import { invalidate } from '../../lib/queries.ts';
import { IconButton } from '../../ui/button.tsx';
import { ErrorBoundary } from '../../ui/error-boundary.tsx';
import { toast } from '../../ui/toast.tsx';
import { CardMessage } from '../../widgets/card-message.tsx';
import { getWidgetView } from '../../widgets/registry.ts';

interface CardFrameProps {
  widget: WidgetView;
  editing: boolean;
  movable: boolean;
  onEdit: () => void;
  onDelete: () => void;
  onHandleKey: (event: KeyboardEvent) => void;
}

/** The box around every card: title, content, and the tools of edit mode. */
export function CardFrame(props: CardFrameProps) {
  const { widget, editing } = props;
  const definition = getWidgetDefinition(widget.type);
  const view = getWidgetView(widget.type);

  let content = <CardMessage>This card type is not known: {widget.type}</CardMessage>;
  if (definition && view) {
    const Content = view.component;
    // Visitors only receive the public part of the settings, so the defaults fill the gaps.
    const config = { ...definition.config.parse({}), ...widget.config };
    content = (
      <ErrorBoundary fallback={<CardMessage>This card could not be shown.</CardMessage>}>
        <Content id={widget.id} config={config} />
      </ErrorBoundary>
    );
  }

  return (
    <section
      aria-label={widget.title || definition?.name}
      data-card={widget.type}
      className={clsx(
        'card relative flex h-full flex-col overflow-hidden',
        editing && 'ring-1 ring-line-strong/40',
      )}
    >
      {widget.title && (
        <h2 className="shrink-0 truncate px-(--card-pad) pt-(--card-pad) font-semibold text-sm">
          {widget.title}
        </h2>
      )}
      <div
        // In edit mode, a press anywhere on the card starts a drag.
        inert={editing}
        className={clsx('scroll-area min-h-0 flex-1', !view?.flush && 'p-(--card-pad)')}
      >
        {content}
      </div>
      {editing && <CardTools {...props} name={widget.title || definition?.name || widget.type} />}
    </section>
  );
}

function CardTools({
  widget,
  name,
  movable,
  onEdit,
  onDelete,
  onHandleKey,
}: CardFrameProps & { name: string }) {
  async function duplicate() {
    try {
      await api.post(`/widgets/${widget.id}/duplicate`);
      await invalidate(['pages']);
    } catch (error) {
      toast.error(error);
    }
  }
  return (
    <>
      <div
        className={clsx('absolute inset-0 z-1', movable && 'cursor-grab active:cursor-grabbing')}
      />
      <div
        className={clsx(
          'absolute top-1.5 z-2 flex rounded-control border border-line bg-surface shadow-card',
          // On the lowest cards, the resize handle needs the corner.
          widget.h === 1 ? 'right-7' : 'right-1.5',
        )}
      >
        {movable && (
          <IconButton
            icon={GripVertical}
            label={`Move ${name}: drag, or use the arrow keys. Hold Shift to resize.`}
            onKeyDown={onHandleKey}
            className="size-8 cursor-grab"
          />
        )}
        <IconButton
          icon={Settings2}
          label={`Edit ${name}`}
          onClick={onEdit}
          className="no-drag size-8"
        />
        <IconButton
          icon={Copy}
          label={`Duplicate ${name}`}
          onClick={duplicate}
          className="no-drag size-8"
        />
        <IconButton
          icon={Trash2}
          label={`Delete ${name}`}
          onClick={onDelete}
          className="no-drag size-8"
        />
      </div>
    </>
  );
}
