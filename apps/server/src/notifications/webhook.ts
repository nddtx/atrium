import { renderTemplate } from '@atrium/shared';
import { parseHeaderLines } from '../lib/outbound.ts';
import { post } from './post.ts';
import type { Sender } from './types.ts';

export const sendWebhook: Sender<'webhook'> = async (config, message) => {
  const body = renderTemplate(config.template, message);
  try {
    JSON.parse(body);
  } catch {
    throw new Error(
      'The template does not produce valid JSON. Did you end each value with "| json"?',
    );
  }
  await post(config.url, {
    method: config.method,
    headers: { 'content-type': 'application/json', ...parseHeaderLines(config.headers) },
    body,
  });
};
