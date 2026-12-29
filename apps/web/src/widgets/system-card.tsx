import type { SystemData } from '@atrium/shared';
import { formatBytes, formatUptimeSeconds } from '../lib/format.ts';
import { CardData } from './card-data.tsx';
import type { WidgetProps } from './registry.ts';

interface MeterProps {
  label: string;
  /** Between 0 and 1. */
  usage: number;
  detail: string;
}

function Meter({ label, usage, detail }: MeterProps) {
  const percent = Math.round(usage * 100);
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
        <span className="font-medium">{label}</span>
        <span className="truncate text-muted tabular-nums">{detail}</span>
      </div>
      {/* biome-ignore lint/a11y/useSemanticElements: CSS cannot style <meter> the same way everywhere. */}
      <div
        role="meter"
        aria-label={label}
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
        className="h-2 overflow-hidden rounded-full bg-raised"
      >
        <div
          className={usage > 0.9 ? 'h-full bg-warn-fill' : 'h-full bg-accent'}
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
}

export function SystemCard({ id }: WidgetProps<'system'>) {
  return (
    <CardData<SystemData> widgetId={id} refreshSeconds={10}>
      {({ cpu, memory, disk, uptimeSeconds }) => (
        <div className="flex h-full flex-col justify-between gap-3">
          {cpu && (
            <Meter
              label="CPU"
              usage={cpu.usage}
              detail={`${Math.round(cpu.usage * 100)}% of ${cpu.cores} cores`}
            />
          )}
          {memory && (
            <Meter
              label="Memory"
              usage={memory.used / memory.total}
              detail={`${formatBytes(memory.used)} of ${formatBytes(memory.total)}`}
            />
          )}
          {disk && (
            <Meter
              label="Disk"
              usage={disk.used / disk.total}
              detail={`${formatBytes(disk.used)} of ${formatBytes(disk.total)}`}
            />
          )}
          {uptimeSeconds !== undefined && (
            <p className="flex justify-between text-sm">
              <span className="font-medium">Uptime</span>
              <span className="text-muted tabular-nums">{formatUptimeSeconds(uptimeSeconds)}</span>
            </p>
          )}
        </div>
      )}
    </CardData>
  );
}
