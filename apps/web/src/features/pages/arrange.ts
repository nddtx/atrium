/** Pure functions that arrange cards on a grid. The dragging itself is done by the grid library. */
import { GRID_COLUMNS, getWidgetDefinition, type Placement } from '@atrium/shared';

export type PlacedCard = Placement & { id: string };

export type Direction = 'left' | 'right' | 'up' | 'down';

const byReadingOrder = (a: Placement, b: Placement) => a.y - b.y || a.x - b.x;

const shareColumns = (a: Placement, b: Placement) => a.x < b.x + b.w && b.x < a.x + a.w;

/** Lets every card fall upwards. If two cards want the same row, `firstId` gets it. */
export function compact(cards: readonly PlacedCard[], firstId?: string): PlacedCard[] {
  const priority = (card: PlacedCard) => (card.id === firstId ? 0 : 1);
  const sorted = cards.toSorted(
    (a, b) => a.y - b.y || priority(a) - priority(b) || byReadingOrder(a, b),
  );
  const placed: PlacedCard[] = [];
  for (const card of sorted) {
    const above = placed.filter((other) => shareColumns(card, other));
    placed.push({ ...card, y: Math.max(0, ...above.map((other) => other.y + other.h)) });
  }
  return placed;
}

/** Moves a card one step, for the arrow keys. Up and down swap places with the next card. */
export function moveCard(
  cards: readonly PlacedCard[],
  id: string,
  direction: Direction,
): PlacedCard[] {
  const card = cards.find((candidate) => candidate.id === id);
  if (!card) return [...cards];
  const replace = (next: PlacedCard) =>
    compact(
      cards.map((other) => (other.id === id ? next : other)),
      id,
    );

  if (direction === 'left') return replace({ ...card, x: Math.max(0, card.x - 1) });
  if (direction === 'right') {
    return replace({ ...card, x: Math.min(GRID_COLUMNS - card.w, card.x + 1) });
  }
  const neighbours = cards.filter((other) => other.id !== id && shareColumns(card, other));
  if (direction === 'up') {
    const above = neighbours.filter((other) => other.y < card.y).sort((a, b) => b.y - a.y)[0];
    return above ? replace({ ...card, y: above.y }) : [...cards];
  }
  const below = neighbours.filter((other) => other.y > card.y).sort((a, b) => a.y - b.y)[0];
  return below ? replace({ ...card, y: below.y + below.h }) : [...cards];
}

export function minimumSize(type: string): { w: number; h: number } {
  return getWidgetDefinition(type)?.minSize ?? { w: 1, h: 1 };
}

/** Changes the size of a card by some columns and rows, within the limits of its type. */
export function resizeCard(
  cards: readonly (PlacedCard & { type: string })[],
  id: string,
  columns: number,
  rows: number,
): PlacedCard[] {
  return compact(
    cards.map((card) => {
      if (card.id !== id) return card;
      const minimum = minimumSize(card.type);
      return {
        ...card,
        w: Math.min(GRID_COLUMNS - card.x, Math.max(minimum.w, card.w + columns)),
        h: Math.max(minimum.h, card.h + rows),
      };
    }),
    id,
  );
}

/**
 * Fits cards into half the columns for tablets, in the same order. Small cards take half the width
 * and others all of it. A small card without a partner is stretched, so there are no gaps.
 */
export function flow(cards: readonly PlacedCard[], columns: number): PlacedCard[] {
  const half = columns / 2;
  const placed: PlacedCard[] = [];
  let single: PlacedCard | undefined;
  let y = 0;
  for (const card of cards.toSorted(byReadingOrder)) {
    if (card.w > half) {
      if (single) single.w = columns;
      single = undefined;
      placed.push({ ...card, x: 0, y, w: columns });
      y += card.h;
    } else if (single) {
      placed.push({ ...card, x: half, y: single.y, w: half });
      y = Math.max(y, single.y + card.h);
      single = undefined;
    } else {
      single = { ...card, x: 0, y, w: half };
      placed.push(single);
      y += card.h;
    }
  }
  if (single) single.w = columns;
  return placed;
}
