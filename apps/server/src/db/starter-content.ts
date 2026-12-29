import { getWidgetDefinition, type Placement, type WidgetType } from '@atrium/shared';
import type { Stores } from './stores/index.ts';

const welcome = `**Welcome to your new homepage.**

- Choose *Edit page* at the top to move, resize and add cards.
- Add services with live status under *Settings → Services*.
- Press \`Ctrl K\` to search pages, services and bookmarks.
`;

const cards: { id: string; type: WidgetType; title: string; config: object; at: Placement }[] = [
  { id: 'search', type: 'search', title: '', config: {}, at: { x: 0, y: 0, w: 9, h: 1 } },
  {
    id: 'welcome',
    type: 'note',
    title: '',
    config: { text: welcome },
    at: { x: 0, y: 1, w: 5, h: 4 },
  },
  {
    id: 'services',
    type: 'service-group',
    title: 'Services',
    config: {},
    at: { x: 5, y: 1, w: 4, h: 4 },
  },
  { id: 'clock', type: 'clock', title: '', config: {}, at: { x: 9, y: 0, w: 3, h: 2 } },
  { id: 'system', type: 'system', title: 'System', config: {}, at: { x: 9, y: 2, w: 3, h: 4 } },
];

/** Gives a new installation one page to start from. Does nothing if there already is a page. */
export function createStarterContent(stores: Stores): void {
  if (stores.pages.list().length > 0) return;
  stores.transaction(() => {
    stores.pages.insert({
      id: 'home',
      name: 'Home',
      icon: 'lucide:house',
      visibility: 'members',
      allowedUsers: [],
    });
    for (const { id, type, title, config, at } of cards) {
      const freeId = stores.widgets.has(id) ? `home-${id}` : id;
      stores.widgets.insert({
        id: freeId,
        pageId: 'home',
        type,
        title,
        ...at,
        config: getWidgetDefinition(type)?.config.parse(config) ?? {},
        secrets: null,
      });
    }
  });
}
