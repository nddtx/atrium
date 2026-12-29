import { type CustomApiData, renderTemplate } from '@atrium/shared';
import { parseHeaderLines } from '../lib/outbound.ts';
import { fetchJson } from './fetch-json.ts';
import type { WidgetProvider } from './types.ts';

/** Templates run on the server, so visitors only receive the finished text and not the whole answer. */
export const customApiProvider: WidgetProvider<'custom-api'> = {
  cacheSeconds: (config) => config.refreshSeconds,
  async load(config): Promise<CustomApiData> {
    if (!config.url) throw new Error('Set an address in the card settings');
    const isPost = config.method === 'POST';
    const data = await fetchJson(config.url, {
      method: config.method,
      headers: {
        ...(isPost && config.body && { 'content-type': 'application/json' }),
        ...parseHeaderLines(config.headers),
      },
      ...(isPost && config.body && { body: config.body }),
    });
    return {
      rows: config.rows.map(({ label, template }) => ({
        label,
        value: renderTemplate(template, data),
      })),
    };
  },
};
