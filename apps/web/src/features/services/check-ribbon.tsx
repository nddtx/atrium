import type { CheckSample } from '@atrium/shared';
import clsx from 'clsx';
import { formatDateTime, formatLatency } from '../../lib/format.ts';

const SLOTS = 30;

/**
 * The latest checks, oldest first. The height shows the response time compared to the slowest check
 * in view. Failed checks are red and always have the full height.
 */
export function CheckRibbon({ samples }: { samples: readonly CheckSample[] }) {
  const recent = samples.slice(-SLOTS);
  const failed = recent.filter((sample) => !sample.ok).length;
  const slowest = Math.max(1, ...recent.map((sample) => sample.latencyMs ?? 0));
  const empty = Array.from({ length: SLOTS - recent.length }, (_, index) => index);
  return (
    <div
      role="img"
      aria-label={`Last ${recent.length} checks: ${failed === 0 ? 'none' : failed} failed`}
      className="flex h-5 min-w-0 items-end gap-0.5"
    >
      {empty.map((index) => (
        <span key={`empty-${index}`} className="h-0.5 max-w-1.5 flex-1 rounded-full bg-line" />
      ))}
      {recent.map((sample) => (
        <span
          key={sample.at}
          title={`${formatDateTime(sample.at)}: ${sample.ok ? formatLatency(sample.latencyMs) : 'failed'}`}
          className={clsx(
            'max-w-1.5 flex-1 rounded-[1.5px]',
            sample.ok ? 'bg-up-fill' : 'bg-down-fill',
          )}
          style={{
            height: sample.ok ? `${25 + 50 * ((sample.latencyMs ?? 0) / slowest)}%` : '100%',
          }}
        />
      ))}
    </div>
  );
}
