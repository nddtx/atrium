import { GRID_COLUMNS, type PageDetail, type WidgetView } from '@atrium/shared';
import { type CSSProperties, type KeyboardEvent, useState } from 'react';
import { GridLayout, type Layout, useContainerWidth } from 'react-grid-layout';
import { useBootstrap } from '../../lib/queries.ts';
import {
  type Direction,
  flow,
  minimumSize,
  moveCard,
  type PlacedCard,
  resizeCard,
} from './arrange.ts';
import { CardFrame } from './card-frame.tsx';
import { saveLayout } from './save-layout.ts';

/** Below this width, cards stack in one column. */
const STACK_WIDTH = 640;
/** Below this width, the page uses half the columns, so cards keep a useful width. */
const HALF_WIDTH = 860;

const arrowKeys: Record<string, { direction: Direction; columns: number; rows: number }> = {
  ArrowLeft: { direction: 'left', columns: -1, rows: 0 },
  ArrowRight: { direction: 'right', columns: 1, rows: 0 },
  ArrowUp: { direction: 'up', columns: 0, rows: -1 },
  ArrowDown: { direction: 'down', columns: 0, rows: 1 },
};

const toCards = (layout: Layout): PlacedCard[] =>
  layout.map(({ i, x, y, w, h }) => ({ id: i, x, y, w, h }));

interface PageGridProps {
  page: PageDetail;
  editing: boolean;
  onEditCard: (widget: WidgetView) => void;
  onDeleteCard: (widget: WidgetView) => void;
}

export function PageGrid({ page, editing, onEditCard, onDeleteCard }: PageGridProps) {
  const compactDensity = useBootstrap().appearance.density === 'compact';
  const rowHeight = compactDensity ? 36 : 44;
  const gap = compactDensity ? 10 : 16;
  const { width, mounted, containerRef } = useContainerWidth({ measureBeforeMount: true });
  const [announcement, setAnnouncement] = useState('');
  const stacked = width < STACK_WIDTH;

  /** Arrow keys on the handle of a card move it. With Shift, they change its size. */
  function onHandleKey(event: KeyboardEvent, widget: WidgetView): void {
    const key = arrowKeys[event.key];
    if (!key || stacked) return;
    event.preventDefault();
    const cards = event.shiftKey
      ? resizeCard(page.widgets, widget.id, key.columns, key.rows)
      : moveCard(page.widgets, widget.id, key.direction);
    const next = cards.find((card) => card.id === widget.id);
    if (next) {
      setAnnouncement(
        `Column ${next.x + 1}, row ${next.y + 1}, ${next.w} columns wide, ${next.h} rows high`,
      );
    }
    void saveLayout(page, cards);
  }

  const frame = (widget: WidgetView) => (
    <CardFrame
      widget={widget}
      editing={editing}
      movable={!stacked}
      onEdit={() => onEditCard(widget)}
      onDelete={() => onDeleteCard(widget)}
      onHandleKey={(event) => onHandleKey(event, widget)}
    />
  );

  // The library measures with a ref on a div, so that element is always there.
  let content = null;
  if (mounted && stacked) {
    content = (
      <div className="flex flex-col gap-3">
        {page.widgets.map((widget) => {
          const height = widget.h * (rowHeight + gap) - gap;
          return (
            <div
              key={widget.id}
              className="stacked-card"
              style={{ '--card-height': `${height}px` } as CSSProperties}
            >
              {frame(widget)}
            </div>
          );
        })}
      </div>
    );
  } else if (mounted) {
    const half = width < HALF_WIDTH && !editing;
    const cards = half ? flow(page.widgets, GRID_COLUMNS / 2) : page.widgets;
    const places = new Map(cards.map((card) => [card.id, card]));
    const layout = page.widgets.map((widget) => {
      const { x, y, w, h } = places.get(widget.id) ?? widget;
      const minimum = minimumSize(widget.type);
      return { i: widget.id, x, y, w, h, minW: Math.min(minimum.w, w), minH: minimum.h };
    });
    const save = (next: Layout) => void saveLayout(page, toCards(next));
    content = (
      <GridLayout
        className={editing ? 'editing' : ''}
        width={width}
        layout={layout}
        gridConfig={{
          cols: half ? GRID_COLUMNS / 2 : GRID_COLUMNS,
          rowHeight,
          margin: [gap, gap],
          containerPadding: [0, 0],
        }}
        // The library's own way to block text selection adds a <style> element, which the
        // Content-Security-Policy forbids. The "editing" class does it instead.
        dragConfig={{ enabled: editing, cancel: '.no-drag', enableUserSelectHack: false }}
        resizeConfig={{ enabled: editing, enableUserSelectHack: false }}
        onDragStop={save}
        onResizeStop={save}
      >
        {page.widgets.map((widget) => (
          <div key={widget.id}>{frame(widget)}</div>
        ))}
      </GridLayout>
    );
  }

  return (
    <div ref={containerRef}>
      {content}
      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>
    </div>
  );
}
