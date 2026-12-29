import { checkTypeLabels, type HistoryRange, type ServiceView } from '@atrium/shared';
import { ExternalLink, Pencil, RefreshCw } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { api } from '../../lib/api.ts';
import { formatDateTime, formatLatency, formatRelative, formatUptime } from '../../lib/format.ts';
import { useExternalLinkProps } from '../../lib/links.ts';
import { invalidate, useCan, useServiceHistory } from '../../lib/queries.ts';
import { Button } from '../../ui/button.tsx';
import { Dialog } from '../../ui/dialog.tsx';
import { Badge, FileBadge, Notice, Spinner } from '../../ui/feedback.tsx';
import { Segmented } from '../../ui/segmented.tsx';
import { toast } from '../../ui/toast.tsx';
import { HistoryChart } from './history-chart.tsx';
import { ServiceFormDialog } from './service-form-dialog.tsx';
import { Status } from './status.tsx';

const ranges = [
  { value: 'day', label: '24 hours' },
  { value: 'week', label: '7 days' },
  { value: 'month', label: '30 days' },
] as const;

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-muted text-sm">{label}</dt>
      <dd className="font-semibold text-lg tabular-nums leading-snug">{children}</dd>
    </div>
  );
}

/** Everything about one service: current state, uptime, response times and outages. */
export function ServiceDialog({ service, onClose }: { service: ServiceView; onClose: () => void }) {
  const canEdit = useCan('content.edit');
  const linkProps = useExternalLinkProps();
  const [editing, setEditing] = useState(false);
  const [checking, setChecking] = useState(false);
  const { status } = service;
  const isChecked = status.state !== 'none';

  async function checkNow() {
    setChecking(true);
    try {
      await api.post(`/services/${service.id}/check`);
      await invalidate(['services']);
    } catch (error) {
      toast.error(error);
    } finally {
      setChecking(false);
    }
  }

  if (editing) return <ServiceFormDialog service={service} onClose={() => setEditing(false)} />;
  return (
    <Dialog
      title={service.name}
      description={service.description}
      size="large"
      onClose={onClose}
      footer={
        <>
          {canEdit && isChecked && (
            <Button icon={RefreshCw} busy={checking} onClick={checkNow}>
              Check now
            </Button>
          )}
          {canEdit && service.source === 'ui' && (
            <Button icon={Pencil} onClick={() => setEditing(true)}>
              Edit
            </Button>
          )}
          {service.url && (
            <a
              href={service.url}
              {...linkProps}
              className="inline-flex min-h-9 items-center gap-2 rounded-control bg-accent px-3 py-1.5 font-medium text-accent-ink text-sm hover:brightness-110"
            >
              <ExternalLink size={16} aria-hidden /> Open
            </a>
          )}
        </>
      }
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <Status state={status.state} />
        {status.since !== null && (
          <span className="text-muted text-sm">since {formatDateTime(status.since)}</span>
        )}
        {service.check && service.check.type !== 'none' && (
          <Badge>
            {checkTypeLabels[service.check.type]} every {service.check.interval} s
          </Badge>
        )}
        {service.tags.map((tag) => (
          <Badge key={tag}>{tag}</Badge>
        ))}
        {canEdit && service.source === 'file' && <FileBadge />}
      </div>
      {status.message && status.state === 'down' && (
        <Notice tone="error" title="Last check failed">
          {status.message}
        </Notice>
      )}
      {isChecked ? (
        <>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-5">
            <Fact label="Response time">{formatLatency(status.latencyMs)}</Fact>
            <Fact label="Uptime 24 hours">{formatUptime(status.uptime.day)}</Fact>
            <Fact label="Uptime 7 days">{formatUptime(status.uptime.week)}</Fact>
            <Fact label="Uptime 30 days">{formatUptime(status.uptime.month)}</Fact>
            <Fact label="Last check">
              {status.lastCheckAt === null ? '–' : formatRelative(status.lastCheckAt)}
            </Fact>
          </dl>
          <History serviceId={service.id} />
        </>
      ) : (
        <p className="text-muted text-sm">This service has no check, so there is no history.</p>
      )}
    </Dialog>
  );
}

function History({ serviceId }: { serviceId: string }) {
  const [range, setRange] = useState<HistoryRange>('day');
  const [asTable, setAsTable] = useState(false);
  const { data, error, dataUpdatedAt } = useServiceHistory(serviceId, range);
  return (
    <section aria-label="History" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Segmented label="Time range" value={range} onChange={setRange} options={ranges} />
        <Button variant="quiet" onClick={() => setAsTable(!asTable)}>
          {asTable ? 'Show chart' : 'Show table'}
        </Button>
      </div>
      {error && <Notice tone="error">{error.message}</Notice>}
      {!data && !error && <Spinner label="Loading history" />}
      {data &&
        (data.buckets.length === 0 ? (
          <p className="py-8 text-center text-muted text-sm">There are no results yet.</p>
        ) : asTable ? (
          <div className="scroll-area max-h-64 rounded-control border border-line">
            <table className="w-full text-left text-sm tabular-nums">
              <thead className="sticky top-0 bg-raised">
                <tr>
                  <th className="px-3 py-1.5 font-medium">Time</th>
                  <th className="px-3 py-1.5 font-medium">Response time</th>
                  <th className="px-3 py-1.5 font-medium">Failed checks</th>
                </tr>
              </thead>
              <tbody>
                {data.buckets.toReversed().map((bucket) => (
                  <tr key={bucket.at} className="border-line border-t">
                    <td className="px-3 py-1.5">{formatDateTime(bucket.at)}</td>
                    <td className="px-3 py-1.5">{formatLatency(bucket.latencyMs)}</td>
                    <td className="px-3 py-1.5">
                      {bucket.total - bucket.up} of {bucket.total}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <HistoryChart history={data} now={dataUpdatedAt} />
        ))}
      {data && data.events.length > 0 && (
        <div>
          <h3 className="mb-1.5 font-semibold text-sm">Changes</h3>
          <ul className="flex flex-col gap-1.5 text-sm">
            {data.events.slice(0, 20).map((event) => (
              <li key={event.at} className="flex flex-wrap items-baseline gap-x-3">
                <Status state={event.state} className="w-16" />
                <span className="text-muted tabular-nums">{formatDateTime(event.at)}</span>
                {event.message && <span className="min-w-0 break-words">{event.message}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
