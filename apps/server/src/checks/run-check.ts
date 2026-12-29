import { setTimeout as sleep } from 'node:timers/promises';
import type { ActiveCheck } from '@atrium/shared';
import { errorMessage } from '../lib/errors.ts';
import { checkDns } from './dns.ts';
import { checkHttp } from './http.ts';
import { checkPing } from './ping.ts';
import { checkTcp } from './tcp.ts';
import { type CheckOutcome, failed } from './types.ts';

function attempt(check: ActiveCheck, serviceUrl: string): Promise<CheckOutcome> {
  switch (check.type) {
    case 'http':
      return checkHttp(check, serviceUrl);
    case 'tcp':
      return checkTcp(check);
    case 'ping':
      return checkPing(check);
    case 'dns':
      return checkDns(check);
  }
}

export interface RunOptions {
  retryDelayMs?: number;
  /** Replaces the network call in tests. */
  attempt?: typeof attempt;
}

/** Runs one check, including retries. Never throws: problems become a failed outcome. */
export async function runCheck(
  check: ActiveCheck,
  serviceUrl: string,
  options: RunOptions = {},
): Promise<CheckOutcome> {
  const { retryDelayMs = 1000, attempt: run = attempt } = options;
  for (let tries = 0; ; tries += 1) {
    const outcome = await run(check, serviceUrl).catch((error) => failed(errorMessage(error)));
    if (outcome.ok || tries >= check.retries) return outcome;
    await sleep(retryDelayMs);
  }
}
