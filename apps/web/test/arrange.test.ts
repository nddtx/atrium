import { describe, expect, it } from 'vitest';
import {
  compact,
  flow,
  moveCard,
  type PlacedCard,
  resizeCard,
} from '../src/features/pages/arrange.ts';

const card = (id: string, x: number, y: number, w: number, h: number): PlacedCard => ({
  id,
  x,
  y,
  w,
  h,
});

/** "a 0,0 4x2" is easier to compare than objects. */
const show = (cards: PlacedCard[]) =>
  cards.map(({ id, x, y, w, h }) => `${id} ${x},${y} ${w}x${h}`).sort();

function hasOverlap(cards: PlacedCard[]): boolean {
  return cards.some((a, index) =>
    cards
      .slice(index + 1)
      .some((b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h),
  );
}

const page = [card('a', 0, 0, 4, 2), card('b', 4, 0, 4, 3), card('c', 0, 2, 4, 2)];

describe('compact', () => {
  it('closes gaps', () => {
    expect(show(compact([card('a', 0, 5, 4, 2), card('b', 0, 9, 4, 1)]))).toEqual([
      'a 0,0 4x2',
      'b 0,2 4x1',
    ]);
  });

  it('separates cards that overlap, and gives one card the first choice', () => {
    const cards = [card('a', 0, 0, 4, 2), card('b', 0, 0, 4, 2)];
    expect(show(compact(cards, 'b'))).toEqual(['a 0,2 4x2', 'b 0,0 4x2']);
  });
});

describe('moveCard', () => {
  it('swaps with the next card when it moves down or up', () => {
    const down = moveCard(page, 'a', 'down');
    expect(show(down)).toEqual(['a 0,2 4x2', 'b 4,0 4x3', 'c 0,0 4x2']);
    expect(show(moveCard(down, 'a', 'up'))).toEqual(show(page));
  });

  it('moves sideways and pushes others away', () => {
    expect(show(moveCard(page, 'a', 'right'))).toEqual(['a 1,0 4x2', 'b 4,2 4x3', 'c 0,2 4x2']);
  });

  it('stops at the edges', () => {
    expect(show(moveCard(page, 'a', 'left'))).toEqual(show(page));
    expect(show(moveCard(page, 'a', 'up'))).toEqual(show(page));
    expect(show(moveCard(page, 'c', 'down'))).toEqual(show(page));
    const right = [card('a', 8, 0, 4, 1)];
    expect(moveCard(right, 'a', 'right')).toEqual(right);
  });

  it('never makes cards overlap', () => {
    let cards = [...page, card('d', 4, 3, 8, 2), card('e', 8, 0, 4, 3)];
    for (const id of ['a', 'd', 'e', 'b', 'c']) {
      for (const direction of ['right', 'down', 'left', 'up', 'down'] as const) {
        cards = moveCard(cards, id, direction);
        expect(hasOverlap(cards)).toBe(false);
        expect(cards).toHaveLength(5);
      }
    }
  });
});

describe('resizeCard', () => {
  const typed = page.map((entry) => ({ ...entry, type: 'service' }));

  it('grows and pushes others down', () => {
    expect(show(resizeCard(typed, 'a', 1, 1))).toEqual(['a 0,0 5x3', 'b 4,3 4x3', 'c 0,3 4x2']);
  });

  it('respects the smallest size of the card type and the edge of the grid', () => {
    expect(resizeCard(typed, 'a', -10, -10).find(({ id }) => id === 'a')).toMatchObject({
      w: 2,
      h: 2,
    });
    expect(resizeCard(typed, 'b', 20, 0).find(({ id }) => id === 'b')).toMatchObject({ w: 8 });
  });
});

describe('flow', () => {
  it('puts small cards in pairs and leaves no gaps', () => {
    const cards = [
      card('a', 0, 0, 3, 2),
      card('b', 3, 0, 3, 4),
      card('c', 6, 0, 3, 2),
      card('d', 0, 4, 9, 1),
    ];
    expect(show(flow(cards, 6))).toEqual(['a 0,0 3x2', 'b 3,0 3x4', 'c 0,4 6x2', 'd 0,6 6x1']);
  });
});
