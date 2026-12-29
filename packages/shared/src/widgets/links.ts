import { z } from 'zod';
import { defineWidget } from './define.ts';

export const bookmarksWidget = defineWidget({
  type: 'bookmarks',
  name: 'Bookmark group',
  description: 'Links from one bookmark group, or your favorites from all groups.',
  icon: 'bookmark',
  category: 'Links',
  defaultSize: { w: 3, h: 5 },
  minSize: { w: 2, h: 2 },
  config: z.strictObject({
    groupId: z.string().max(64).default(''),
    layout: z.enum(['list', 'icons']).default('list'),
  }),
  fields: [
    {
      key: 'groupId',
      label: 'Group',
      type: 'bookmark-group',
      help: 'Choose "Favorites" to collect the starred links from every group.',
    },
    {
      key: 'layout',
      label: 'Layout',
      type: 'select',
      options: [
        { value: 'list', label: 'List' },
        { value: 'icons', label: 'Icons' },
      ],
    },
  ],
  references: (config) =>
    config.groupId ? { bookmarkGroupIds: [config.groupId] } : { favoriteBookmarks: true },
});

const searchUrlSchema = z
  .string()
  .trim()
  .max(1000)
  .refine(
    (value) => /^https?:\/\//.test(value) && value.includes('%s'),
    'Use an http(s) address with %s where the search text goes',
  );

export const defaultSearchEngines = [
  { name: 'DuckDuckGo', url: 'https://duckduckgo.com/?q=%s' },
  { name: 'Google', url: 'https://www.google.com/search?q=%s' },
  { name: 'Wikipedia', url: 'https://en.wikipedia.org/w/index.php?search=%s' },
];

export const searchWidget = defineWidget({
  type: 'search',
  name: 'Search bar',
  description: 'Search the web with the engines you choose.',
  icon: 'search',
  category: 'Links',
  defaultSize: { w: 6, h: 1 },
  minSize: { w: 3, h: 1 },
  config: z.strictObject({
    engines: z
      .array(z.strictObject({ name: z.string().trim().min(1).max(40), url: searchUrlSchema }))
      .min(1, 'Add at least one search engine')
      .max(20)
      .default(defaultSearchEngines),
    autofocus: z.boolean().default(false),
  }),
  fields: [
    {
      key: 'engines',
      label: 'Search engines',
      type: 'list',
      help: 'The first engine is the default. Put %s where the search text goes.',
      fields: [
        { key: 'name', label: 'Name', type: 'text', required: true },
        {
          key: 'url',
          label: 'Address',
          type: 'text',
          required: true,
          placeholder: 'https://example.com/search?q=%s',
        },
      ],
    },
    { key: 'autofocus', label: 'Focus when the page opens', type: 'switch' },
  ],
});
