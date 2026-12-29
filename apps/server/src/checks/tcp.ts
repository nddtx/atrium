import { connect } from 'node:net';
import type { CheckOf } from '@atrium/shared';
import { guardedLookup, isBlockedAddress } from '../lib/outbound.ts';
import { type CheckOutcome, failed, succeeded } from './types.ts';

export function checkTcp(check: CheckOf<'tcp'>): Promise<CheckOutcome> {
  const host = check.host.replace(/^\[|\]$/g, '');
  if (isBlockedAddress(host)) return Promise.resolve(failed(`${host} is a blocked address`));

  return new Promise((resolve) => {
    const start = performance.now();
    const socket = connect({ host, port: check.port, lookup: guardedLookup as never });
    const finish = (outcome: CheckOutcome) => {
      socket.destroy();
      resolve(outcome);
    };
    socket.setTimeout(check.timeout * 1000, () =>
      finish(failed(`No answer within ${check.timeout} s`)),
    );
    socket.once('connect', () =>
      finish(succeeded(performance.now() - start, `Port ${check.port} is open`)),
    );
    socket.once('error', (error) => finish(failed(error.message)));
  });
}
