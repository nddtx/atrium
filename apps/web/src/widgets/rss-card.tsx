import type { FeedData } from '@atrium/shared';
import { formatRelative } from '../lib/format.ts';
import { useExternalLinkProps } from '../lib/links.ts';
import { CardData } from './card-data.tsx';
import { CardMessage } from './card-message.tsx';
import type { WidgetProps } from './registry.ts';

export function RssCard({ id, config }: WidgetProps<'rss'>) {
  const linkProps = useExternalLinkProps();
  return (
    <CardData<FeedData> widgetId={id} refreshSeconds={600}>
      {({ entries }) =>
        entries.length === 0 ? (
          <CardMessage>This feed has no entries.</CardMessage>
        ) : (
          <ul className="flex flex-col gap-(--row-gap)">
            {entries.map((entry, index) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: feeds can repeat a title and a link.
              <li key={index} className="leading-snug">
                {entry.link ? (
                  <a href={entry.link} {...linkProps} className="hover:underline">
                    {entry.title}
                  </a>
                ) : (
                  entry.title
                )}
                {config.showDate && entry.publishedAt !== null && (
                  <span className="block text-muted text-xs">
                    {formatRelative(entry.publishedAt)}
                  </span>
                )}
              </li>
            ))}
          </ul>
        )
      }
    </CardData>
  );
}
