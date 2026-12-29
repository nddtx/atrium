import type { AuditEntry } from '@atrium/shared';
import { useInfiniteQuery } from '@tanstack/react-query';
import { api } from '../../lib/api.ts';
import { formatDateTime } from '../../lib/format.ts';
import { Button } from '../../ui/button.tsx';
import { Notice, Spinner } from '../../ui/feedback.tsx';
import { Section } from './section.tsx';

const PAGE_SIZE = 50;

export function AuditSection() {
  const { data, error, hasNextPage, fetchNextPage, isFetchingNextPage } = useInfiniteQuery({
    queryKey: ['audit'],
    initialPageParam: undefined as number | undefined,
    queryFn: ({ pageParam }) =>
      api.get<AuditEntry[]>(
        `/audit?limit=${PAGE_SIZE}${pageParam === undefined ? '' : `&before=${pageParam}`}`,
      ),
    getNextPageParam: (last) => (last.length === PAGE_SIZE ? last.at(-1)?.id : undefined),
    staleTime: 0,
  });
  return (
    <Section title="Audit log" description="Sign-ins and changes, newest first.">
      {error && <Notice tone="error">{error.message}</Notice>}
      {!data && !error && <Spinner />}
      {data && (
        <div className="scroll-area">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-line border-b text-muted">
                <th className="py-2 pr-4 font-medium">Time</th>
                <th className="py-2 pr-4 font-medium">User</th>
                <th className="py-2 pr-4 font-medium">Action</th>
                <th className="py-2 pr-4 font-medium">Item</th>
                <th className="py-2 font-medium">Address</th>
              </tr>
            </thead>
            <tbody>
              {data.pages.flat().map((entry) => (
                <tr key={entry.id} className="border-line border-b align-top last:border-b-0">
                  <td className="py-2 pr-4 whitespace-nowrap tabular-nums">
                    {formatDateTime(entry.at)}
                  </td>
                  <td className="py-2 pr-4">{entry.username ?? '–'}</td>
                  <td className="py-2 pr-4 whitespace-nowrap">{entry.action}</td>
                  <td className="py-2 pr-4">
                    {entry.target}
                    {entry.detail && (
                      <span className="block break-words text-muted">{entry.detail}</span>
                    )}
                  </td>
                  <td className="py-2 tabular-nums">{entry.ip}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {hasNextPage && (
        <Button className="mt-3" busy={isFetchingNextPage} onClick={() => void fetchNextPage()}>
          Show older entries
        </Button>
      )}
    </Section>
  );
}
