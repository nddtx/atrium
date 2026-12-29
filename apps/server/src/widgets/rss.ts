import { type FeedData, isHttpUrl } from '@atrium/shared';
import { XMLParser } from 'fast-xml-parser';
import { outboundRequest } from '../lib/outbound.ts';
import type { WidgetProvider } from './types.ts';

type Node = Record<string, unknown>;

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@',
  // Titles such as "2024" or "1.10" must stay text.
  parseTagValue: false,
  isArray: (name) => ['item', 'entry', 'link'].includes(name),
});

function text(value: unknown): string {
  const raw = value !== null && typeof value === 'object' ? (value as Node)['#text'] : value;
  return String(raw ?? '')
    .replace(/<[^>]*>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** RSS has the address as text. Atom has it in an attribute, sometimes with several relations. */
function linkOf(entry: Node, base: string): string {
  const links = (Array.isArray(entry.link) ? entry.link : [entry.link]) as unknown[];
  const candidates = links.map((link) =>
    link !== null && typeof link === 'object'
      ? { href: String((link as Node)['@href'] ?? text(link)), rel: (link as Node)['@rel'] }
      : { href: String(link ?? ''), rel: undefined },
  );
  const best = candidates.find(({ rel }) => rel === 'alternate') ?? candidates[0];
  try {
    const url = new URL(best?.href.trim() ?? '', base).href;
    return best?.href && isHttpUrl(url) ? url : '';
  } catch {
    return '';
  }
}

/** Understands RSS 2.0, RSS 1.0 (RDF) and Atom. */
export function parseFeed(xml: string, url: string): FeedData {
  let root: Node;
  try {
    root = parser.parse(xml) as Node;
  } catch {
    throw new Error('The feed is not valid XML');
  }
  const rss = (root.rss as Node | undefined)?.channel as Node | undefined;
  const rdf = root['rdf:RDF'] as Node | undefined;
  const atom = root.feed as Node | undefined;
  const channel = rss ?? (rdf?.channel as Node | undefined) ?? atom;
  const entries = (rss?.item ?? rdf?.item ?? atom?.entry ?? []) as Node[];
  if (!channel) throw new Error('The address does not contain an RSS or Atom feed');

  return {
    title: text(channel.title),
    entries: entries.map((entry) => {
      const date = text(entry.pubDate ?? entry['dc:date'] ?? entry.published ?? entry.updated);
      const time = Date.parse(date);
      return {
        title: text(entry.title) || 'Untitled',
        link: linkOf(entry, url),
        publishedAt: Number.isNaN(time) ? null : time,
      };
    }),
  };
}

export const rssProvider: WidgetProvider<'rss'> = {
  cacheSeconds: () => 600,
  async load(config): Promise<FeedData> {
    if (!config.url) throw new Error('Set a feed address in the card settings');
    const response = await outboundRequest(config.url, {
      headers: { accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml' },
      maxBytes: 5_000_000,
      rejectLargeBody: true,
    });
    if (response.status !== 200) throw new Error(`The feed answered with HTTP ${response.status}`);
    const feed = parseFeed(response.body.toString('utf8'), config.url);
    return { ...feed, entries: feed.entries.slice(0, config.limit) };
  },
};
