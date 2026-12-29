import { execFile } from 'node:child_process';
import type { CheckOf } from '@atrium/shared';
import { type CheckOutcome, failed, succeeded } from './types.ts';

/** Reads the round-trip time from the output of ping, for example "time=1.23 ms" or "time<1ms". */
export function parsePingTime(output: string): number | null {
  const match = /time[=<]\s*([\d.]+)\s*ms/i.exec(output);
  return match ? Number(match[1]) : null;
}

/**
 * Uses the system's ping program, which can send ICMP without the server running as root.
 * The host is passed as a single argument and never reaches a shell.
 */
export function checkPing(check: CheckOf<'ping'>): Promise<CheckOutcome> {
  const args =
    process.platform === 'win32'
      ? ['-n', '1', '-w', String(check.timeout * 1000), check.host]
      : ['-n', '-c', '1', '-W', String(check.timeout), check.host];

  return new Promise((resolve) => {
    execFile('ping', args, { timeout: check.timeout * 1000 + 1000 }, (error, stdout, stderr) => {
      if (error && 'code' in error && error.code === 'ENOENT') {
        return resolve(failed('The ping program is not available'));
      }
      const latency = parsePingTime(stdout);
      if (!error && latency !== null) return resolve(succeeded(latency, 'Ping answered'));
      const reason = stderr.trim().split('\n')[0];
      resolve(failed(reason || `No answer within ${check.timeout} s`));
    });
  });
}
