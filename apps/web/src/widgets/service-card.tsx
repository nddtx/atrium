import type { ServiceView } from '@atrium/shared';
import { useState } from 'react';
import { CheckRibbon } from '../features/services/check-ribbon.tsx';
import { ServiceDialog } from '../features/services/service-dialog.tsx';
import { Status } from '../features/services/status.tsx';
import { formatLatency, formatUptime } from '../lib/format.ts';
import { useExternalLinkProps } from '../lib/links.ts';
import { useServices } from '../lib/queries.ts';
import { AppIcon } from '../ui/app-icon.tsx';
import { CardMessage } from './card-message.tsx';
import type { WidgetProps } from './registry.ts';

export function ServiceCard({ config }: WidgetProps<'service'>) {
  const { data: services, error } = useServices();
  const service = services?.find((candidate) => candidate.id === config.serviceId);
  if (error) return <CardMessage>{error.message}</CardMessage>;
  if (!services) return null;
  if (!config.serviceId) return <CardMessage>Choose a service in the card settings.</CardMessage>;
  if (!service) return <CardMessage>This service does not exist any more.</CardMessage>;
  return <ServiceSummary service={service} {...config} />;
}

interface ServiceSummaryProps {
  service: ServiceView;
  showUptime: boolean;
  showHistory: boolean;
}

function ServiceSummary({ service, showUptime, showHistory }: ServiceSummaryProps) {
  const [open, setOpen] = useState(false);
  const linkProps = useExternalLinkProps();
  const { status } = service;
  const isChecked = status.state !== 'none';
  return (
    <div className="flex h-full flex-col justify-between gap-2">
      <div className="flex items-center gap-3">
        <AppIcon icon={service.icon} name={service.name} className="size-8" />
        <div className="min-w-0 flex-1">
          {service.url ? (
            <a
              href={service.url}
              {...linkProps}
              className="block truncate font-semibold hover:underline"
            >
              {service.name}
            </a>
          ) : (
            <span className="block truncate font-semibold">{service.name}</span>
          )}
          {service.description && (
            <span className="block truncate text-muted text-sm">{service.description}</span>
          )}
        </div>
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={`Details of ${service.name}`}
          className="-my-1 shrink-0 rounded-control px-1.5 py-1 text-right hover:bg-raised"
        >
          <Status state={status.state} iconOnly={status.state === 'pending'} />
          {status.state === 'up' && (
            <span className="block text-muted text-xs tabular-nums">
              {formatLatency(status.latencyMs)}
            </span>
          )}
        </button>
      </div>
      {isChecked && (showHistory || showUptime) && (
        <div className="flex items-end gap-3">
          <div className="min-w-0 flex-1">
            {showHistory && <CheckRibbon samples={status.recent} />}
          </div>
          {showUptime && (
            <span
              className="text-muted text-xs tabular-nums leading-none"
              title="Uptime in the last 24 hours"
            >
              {formatUptime(status.uptime.day)} <span className="sr-only">uptime</span>
            </span>
          )}
        </div>
      )}
      {open && <ServiceDialog service={service} onClose={() => setOpen(false)} />}
    </div>
  );
}
