import type { PageDetail, Placement } from '@atrium/shared';
import { api } from '../../lib/api.ts';
import { queryClient } from '../../lib/queries.ts';
import { toast } from '../../ui/toast.tsx';
import type { PlacedCard } from './arrange.ts';

const samePlace = (a: Placement, b: Placement) =>
  a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;

/** Requests run one after the other, so the last change always wins. */
let queue = Promise.resolve();

/** Shows a new arrangement at once and stores it in the background. */
export async function saveLayout(page: PageDetail, cards: readonly PlacedCard[]): Promise<void> {
  const places = new Map(cards.map(({ id, x, y, w, h }) => [id, { x, y, w, h }]));
  const moved = page.widgets.some((widget) => {
    const place = places.get(widget.id);
    return place && !samePlace(widget, place);
  });
  if (!moved) return;

  const queryKey = ['pages', page.id];
  // A reload that is still running would bring back the old positions.
  await queryClient.cancelQueries({ queryKey });
  queryClient.setQueryData<PageDetail>(queryKey, (current) =>
    current
      ? {
          ...current,
          widgets: current.widgets.map((widget) => ({ ...widget, ...places.get(widget.id) })),
        }
      : current,
  );
  const widgets = [...places].map(([id, place]) => ({ id, ...place }));
  queue = queue
    .then(() => api.put(`/pages/${page.id}/layout`, { widgets }))
    .then(
      () => undefined,
      (error) => {
        toast.error(error);
        void queryClient.invalidateQueries({ queryKey });
      },
    );
  await queue;
}
