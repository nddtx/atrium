import type { ServiceView } from '@atrium/shared';
import { useState } from 'react';
import { ServiceDialog } from '../features/services/service-dialog.tsx';
import { Status, stateStyles } from '../features/services/status.tsx';
import { formatLatency } from '../lib/format.ts';
import { useExternalLinkProps } from '../lib/links.ts';
import { useServices } from '../lib/queries.ts';
import { AppIcon } from '../ui/app-icon.tsx';
import { CardMessage } from './card-message.tsx';
import type { WidgetProps } from './registry.ts';

export function ServiceGroupCard({ config }: WidgetProps<'service-group'>) {
  const { data, error } = useServices();
  const [openId, setOpenId] = useState<string>();
  if (error) return <CardMessage>{error.message}</CardMessage>;
  if (!data) return null;

  const services = data.filter((service) => !config.group || service.group === config.group);
  if (services.length === 0) return <CardMessage>There are no services here yet.</CardMessage>;
  // With one group, the card title says which one it is.
  const groups = config.group
    ? [['', services] as const]
    : [...Map.groupBy(services, (service) => service.group)];
  const opened = data.find((service) => service.id === openId);

  return (
    <div className="flex flex-col gap-4">
      {groups.map(([group, members]) => (
        <section key={group} aria-label={group || undefined}>
          {group && <h3 className="mb-1.5 font-semibold text-muted text-sm">{group}</h3>}
          {config.layout === 'tiles' ? (
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(5.25rem,1fr))] gap-2">
              {members.map((service) => (
                <ServiceTile key={service.id} service={service} onOpen={setOpenId} />
              ))}
            </ul>
          ) : (
            <ul className="flex flex-col gap-(--row-gap)">
              {members.map((service) => (
                <ServiceRow
                  key={service.id}
                  service={service}
                  showDescription={config.showDescription}
                  onOpen={setOpenId}
                />
              ))}
            </ul>
          )}
        </section>
      ))}
      {opened && <ServiceDialog service={opened} onClose={() => setOpenId(undefined)} />}
    </div>
  );
}

interface ItemProps {
  service: ServiceView;
  onOpen: (id: string) => void;
}

function ServiceRow({
  service,
  showDescription,
  onOpen,
}: ItemProps & { showDescription: boolean }) {
  const linkProps = useExternalLinkProps();
  const { status } = service;
  return (
    <li className="flex items-center gap-3">
      <AppIcon icon={service.icon} name={service.name} className="size-7" />
      <div className="min-w-0 flex-1 leading-tight">
        {service.url ? (
          <a
            href={service.url}
            {...linkProps}
            className="block truncate font-medium hover:underline"
          >
            {service.name}
          </a>
        ) : (
          <span className="block truncate font-medium">{service.name}</span>
        )}
        {showDescription && service.description && (
          <span className="block truncate text-muted text-sm">{service.description}</span>
        )}
      </div>
      {status.state !== 'none' && (
        <button
          type="button"
          aria-label={`Details of ${service.name}: ${stateStyles[status.state].label}`}
          onClick={() => onOpen(service.id)}
          className="flex shrink-0 items-center gap-2 rounded-control px-1.5 py-1 hover:bg-raised"
        >
          <span className="text-muted text-xs tabular-nums">
            {status.state === 'up' && formatLatency(status.latencyMs)}
          </span>
          <Status state={status.state} iconOnly={status.state !== 'down'} />
        </button>
      )}
    </li>
  );
}

function ServiceTile({ service, onOpen }: ItemProps) {
  const linkProps = useExternalLinkProps();
  const { state } = service.status;
  const content = (
    <>
      <AppIcon icon={service.icon} name={service.name} className="size-9" />
      <span className="line-clamp-2 w-full break-words text-sm leading-tight">{service.name}</span>
    </>
  );
  const classes =
    'flex h-full flex-col items-center gap-2 rounded-control px-2 pt-4 pb-3 text-center';
  return (
    <li className="relative">
      {service.url ? (
        <a
          href={service.url}
          title={service.description || undefined}
          {...linkProps}
          className={`${classes} hover:bg-raised`}
        >
          {content}
        </a>
      ) : (
        <div className={classes}>{content}</div>
      )}
      {state !== 'none' && (
        <button
          type="button"
          aria-label={`Details of ${service.name}: ${stateStyles[state].label}`}
          title={stateStyles[state].label}
          onClick={() => onOpen(service.id)}
          className="absolute top-0.5 right-0.5 flex rounded-full p-1 hover:bg-raised"
        >
          <Status state={state} iconOnly />
        </button>
      )}
    </li>
  );
}
