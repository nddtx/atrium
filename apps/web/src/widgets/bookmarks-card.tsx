import { useExternalLinkProps } from '../lib/links.ts';
import { useBookmarkGroups } from '../lib/queries.ts';
import { AppIcon } from '../ui/app-icon.tsx';
import { CardMessage } from './card-message.tsx';
import type { WidgetProps } from './registry.ts';

export function BookmarksCard({ config }: WidgetProps<'bookmarks'>) {
  const { data: groups, error } = useBookmarkGroups();
  const linkProps = useExternalLinkProps();
  if (error) return <CardMessage>{error.message}</CardMessage>;
  if (!groups) return null;

  const group = groups.find((candidate) => candidate.id === config.groupId);
  if (config.groupId && !group) {
    return <CardMessage>This bookmark group does not exist any more.</CardMessage>;
  }
  const links = group
    ? group.links
    : groups.flatMap((candidate) => candidate.links.filter((link) => link.favorite));
  if (links.length === 0) {
    return (
      <CardMessage>
        {group ? 'This group has no links yet.' : 'Star a bookmark to see it here.'}
      </CardMessage>
    );
  }

  const isList = config.layout === 'list';
  return (
    <ul
      className={
        isList
          ? '-mx-2 flex flex-col'
          : 'grid grid-cols-[repeat(auto-fill,minmax(5.5rem,1fr))] gap-1'
      }
    >
      {links.map((link, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: links have no id and can repeat.
        <li key={index}>
          <a
            href={link.url}
            title={link.description || undefined}
            {...linkProps}
            className={
              isList
                ? 'flex items-center gap-3 rounded-control px-2 py-[calc(var(--row-gap)*0.6)] hover:bg-raised'
                : 'flex h-full flex-col items-center gap-2 rounded-control p-2.5 text-center hover:bg-raised'
            }
          >
            <AppIcon
              icon={link.icon}
              name={link.name}
              className={isList ? 'size-5 text-xs' : 'size-8'}
            />
            <span
              className={
                isList ? 'truncate' : 'line-clamp-2 w-full break-words text-sm leading-tight'
              }
            >
              {link.name}
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}
