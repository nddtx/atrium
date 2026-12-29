import type { HistoryBucket, HistoryRange, ServiceHistory } from '@atrium/shared';
import { type PointerEvent, useId, useMemo, useState } from 'react';
import { formatDateTime, formatLatency } from '../../lib/format.ts';
import { useWidth } from '../../lib/use-width.ts';

const HOUR = 3_600_000;
const HEIGHT = 200;
const MARGIN = { top: 10, right: 8, bottom: 22, left: 48 };
/** The strip under the plot that shows failed checks. */
const STRIP_HEIGHT = 8;
const STRIP_GAP = 6;

const ranges: Record<HistoryRange, { length: number; bucket: number; tick: number }> = {
  day: { length: 24 * HOUR, bucket: HOUR / 4, tick: 6 * HOUR },
  week: { length: 7 * 24 * HOUR, bucket: HOUR, tick: 24 * HOUR },
  month: { length: 30 * 24 * HOUR, bucket: 6 * HOUR, tick: 7 * 24 * HOUR },
};

/** Joins buckets, because a month of hours has more points than the chart has room for. */
export function mergeBuckets(buckets: readonly HistoryBucket[], size: number): HistoryBucket[] {
  const groups = Map.groupBy(buckets, (bucket) => Math.floor(bucket.at / size) * size);
  return [...groups].map(([at, group]) => {
    const up = group.reduce((sum, bucket) => sum + bucket.up, 0);
    const latency = group.reduce((sum, bucket) => sum + (bucket.latencyMs ?? 0) * bucket.up, 0);
    return {
      at,
      total: group.reduce((sum, bucket) => sum + bucket.total, 0),
      up,
      latencyMs: up > 0 ? Math.round(latency / up) : null,
    };
  });
}

/** Rounds up to 1, 2 or 5 times a power of ten, so the axis has round numbers. */
export function niceMaximum(value: number): number {
  const power = 10 ** Math.floor(Math.log10(Math.max(1, value)));
  const step = [1, 2, 5, 10].find((candidate) => candidate * power >= value) ?? 10;
  return step * power;
}

function stripColor(bucket: HistoryBucket): string {
  if (bucket.up === bucket.total) return 'var(--up-fill)';
  return bucket.up === 0 ? 'var(--down-fill)' : 'var(--warn-fill)';
}

/** Local midnights and hours look better on the axis than multiples of UTC. */
function timeTicks(from: number, to: number, step: number): number[] {
  const first = new Date(from);
  first.setMinutes(0, 0, 0);
  first.setHours(step >= 24 * HOUR ? 0 : Math.floor(first.getHours() / 6) * 6);
  const ticks: number[] = [];
  for (let at = first.getTime(); at <= to; at += step) if (at >= from) ticks.push(at);
  return ticks;
}

interface HistoryChartProps {
  history: ServiceHistory;
  /** The right edge of the chart: the time when the data was loaded. */
  now: number;
}

/** Response time as a line, with a strip for failed checks below it. */
export function HistoryChart({ history, now }: HistoryChartProps) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hovered, setHovered] = useState<HistoryBucket | null>(null);
  const titleId = useId();
  const range = ranges[history.range];

  const buckets = useMemo(
    () => mergeBuckets(history.buckets, range.bucket),
    [history.buckets, range.bucket],
  );
  const from = now - range.length;

  const plotBottom = HEIGHT - MARGIN.bottom - STRIP_HEIGHT - STRIP_GAP;
  const plotHeight = plotBottom - MARGIN.top;
  const innerWidth = Math.max(0, width - MARGIN.left - MARGIN.right);
  const maximum = niceMaximum(Math.max(...buckets.map((bucket) => bucket.latencyMs ?? 0), 10));
  const x = (at: number) => MARGIN.left + ((at - from) / range.length) * innerWidth;
  const y = (latency: number) => plotBottom - (latency / maximum) * plotHeight;
  const middle = (bucket: HistoryBucket) =>
    x(Math.min(now, Math.max(from, bucket.at + range.bucket / 2)));

  // A gap in the data starts a new line instead of a bridge that suggests measurements.
  let path = '';
  let previous: HistoryBucket | undefined;
  for (const bucket of buckets) {
    if (bucket.latencyMs === null) {
      previous = undefined;
      continue;
    }
    const joined = previous && bucket.at - previous.at <= range.bucket * 1.5;
    path += `${joined ? 'L' : 'M'}${middle(bucket).toFixed(1)} ${y(bucket.latencyMs).toFixed(1)}`;
    // A single point has no length, but round line ends make it visible.
    if (!joined) path += 'h0';
    previous = bucket;
  }

  function onPointerMove(event: PointerEvent<SVGSVGElement>): void {
    const offset = event.clientX - event.currentTarget.getBoundingClientRect().left;
    const nearest = buckets.reduce<HistoryBucket | null>(
      (best, bucket) =>
        !best || Math.abs(middle(bucket) - offset) < Math.abs(middle(best) - offset)
          ? bucket
          : best,
      null,
    );
    setHovered(nearest);
  }

  const formatTick = new Intl.DateTimeFormat(
    undefined,
    history.range === 'day'
      ? { hour: '2-digit', minute: '2-digit' }
      : { day: 'numeric', month: 'short' },
  );

  return (
    <div ref={ref} className="relative">
      {width > 0 && (
        <svg
          width={width}
          height={HEIGHT}
          role="img"
          aria-labelledby={titleId}
          onPointerMove={onPointerMove}
          onPointerLeave={() => setHovered(null)}
          className="block touch-pan-y"
        >
          <title id={titleId}>Response time and failed checks over time</title>
          {[0, maximum / 2, maximum].map((value) => (
            <g key={value}>
              <line
                x1={MARGIN.left}
                x2={width - MARGIN.right}
                y1={y(value)}
                y2={y(value)}
                stroke="var(--line)"
              />
              <text
                x={MARGIN.left - 8}
                y={y(value)}
                dy="0.32em"
                textAnchor="end"
                fontSize="12"
                fill="var(--muted)"
              >
                {formatLatency(value)}
              </text>
            </g>
          ))}
          {timeTicks(from, now, range.tick).map((at) => (
            <text
              key={at}
              x={Math.min(Math.max(x(at), MARGIN.left + 16), width - MARGIN.right - 18)}
              y={HEIGHT - 6}
              textAnchor="middle"
              fontSize="12"
              fill="var(--muted)"
            >
              {formatTick.format(at)}
            </text>
          ))}
          <path
            d={path}
            fill="none"
            stroke="var(--accent-text)"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {buckets.map((bucket) => {
            const start = Math.max(MARGIN.left, x(bucket.at));
            const end = Math.min(width - MARGIN.right, x(bucket.at + range.bucket));
            const failed = bucket.up < bucket.total;
            return (
              <rect
                key={bucket.at}
                x={start}
                width={Math.max(1, end - start - 1)}
                // Trouble is taller as well as another color.
                y={plotBottom + STRIP_GAP + (failed ? 0 : STRIP_HEIGHT / 4)}
                height={failed ? STRIP_HEIGHT : STRIP_HEIGHT / 2}
                fill={stripColor(bucket)}
              />
            );
          })}
          {hovered && (
            <g pointerEvents="none">
              <line
                x1={middle(hovered)}
                x2={middle(hovered)}
                y1={MARGIN.top}
                y2={plotBottom}
                stroke="var(--line-strong)"
              />
              {hovered.latencyMs !== null && (
                <circle
                  cx={middle(hovered)}
                  cy={y(hovered.latencyMs)}
                  r="4"
                  fill="var(--accent-text)"
                  stroke="var(--surface)"
                  strokeWidth="2"
                />
              )}
            </g>
          )}
        </svg>
      )}
      {hovered && (
        <div
          className="pointer-events-none absolute top-0 z-10 w-44 rounded-control border border-line bg-surface px-3 py-2 text-xs shadow-high"
          style={{ left: Math.max(0, Math.min(width - 176, middle(hovered) - 88)) }}
        >
          <p className="text-muted">{formatDateTime(hovered.at)}</p>
          <p className="font-semibold text-sm">{formatLatency(hovered.latencyMs)}</p>
          <p>
            {hovered.total - hovered.up} of {hovered.total} checks failed
          </p>
        </div>
      )}
    </div>
  );
}
