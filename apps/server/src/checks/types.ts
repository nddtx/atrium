export interface CheckOutcome {
  ok: boolean;
  /** Null if there was no answer. */
  latencyMs: number | null;
  /** Short explanation, shown to editors and in alerts. */
  message: string;
}

export const succeeded = (latencyMs: number, message: string): CheckOutcome => ({
  ok: true,
  latencyMs: Math.round(latencyMs),
  message,
});

export const failed = (message: string, latencyMs: number | null = null): CheckOutcome => ({
  ok: false,
  latencyMs: latencyMs === null ? null : Math.round(latencyMs),
  message,
});
