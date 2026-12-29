import type { CustomApiData } from '@atrium/shared';
import { useExternalLinkProps } from '../lib/links.ts';
import { CardData } from './card-data.tsx';
import type { WidgetProps } from './registry.ts';

export function CustomApiCard({ id, config }: WidgetProps<'custom-api'>) {
  const linkProps = useExternalLinkProps();
  const content = (
    <CardData<CustomApiData> widgetId={id} refreshSeconds={config.refreshSeconds}>
      {({ rows }) => <Rows rows={rows} />}
    </CardData>
  );
  if (!config.link) return content;
  return (
    <a href={config.link} {...linkProps} className="block h-full rounded-control">
      {content}
    </a>
  );
}

/** One row becomes a big number. More rows become a list. */
function Rows({ rows }: CustomApiData) {
  const [first] = rows;
  if (rows.length === 1 && first) {
    return (
      <div className="flex h-full flex-col justify-center">
        <p className="break-words font-semibold text-3xl tabular-nums leading-tight tracking-tight">
          {first.value}
        </p>
        {first.label && <p className="text-muted text-sm">{first.label}</p>}
      </div>
    );
  }
  return (
    <dl className="flex flex-col gap-(--row-gap) text-sm">
      {rows.map(({ label, value }, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: labels can repeat or be empty.
        <div key={index} className="flex justify-between gap-3">
          <dt className="text-muted">{label}</dt>
          <dd className="min-w-0 break-words text-right font-medium tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
