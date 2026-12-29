import { describe, expect, it } from 'vitest';
import { mergeBuckets, niceMaximum } from '../src/features/services/history-chart.tsx';
import { formatUptime } from '../src/lib/format.ts';

describe('mergeBuckets', () => {
  it('adds up checks and weighs the response time by successful checks', () => {
    const merged = mergeBuckets(
      [
        { at: 0, total: 10, up: 10, latencyMs: 100 },
        { at: 60, total: 10, up: 5, latencyMs: 400 },
        { at: 120, total: 10, up: 0, latencyMs: null },
      ],
      120,
    );
    expect(merged).toEqual([
      { at: 0, total: 20, up: 15, latencyMs: 200 },
      { at: 120, total: 10, up: 0, latencyMs: null },
    ]);
  });
});

describe('niceMaximum', () => {
  it.each([
    [0, 1],
    [10, 10],
    [11, 20],
    [230, 500],
    [999, 1000],
  ])('rounds %d up to %d', (value, expected) => {
    expect(niceMaximum(value)).toBe(expected);
  });
});

describe('formatUptime', () => {
  it('never rounds a failure away', () => {
    expect(formatUptime(1)).toBe('100%');
    expect(formatUptime(0.999999)).toBe('99.99%');
    expect(formatUptime(0.9512)).toBe('95.1%');
    expect(formatUptime(0)).toBe('0%');
    expect(formatUptime(null)).toBe('–');
  });
});
