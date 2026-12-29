import { z } from 'zod';

/** Protocols a user may put behind a clickable link. Notably excludes "javascript:" and "data:". */
const linkProtocols = new Set([
  'http:',
  'https:',
  'mailto:',
  'tel:',
  'ssh:',
  'sftp:',
  'ftp:',
  'smb:',
  'rdp:',
  'vnc:',
  'steam:',
]);

export function isSafeLink(value: string): boolean {
  try {
    return linkProtocols.has(new URL(value).protocol);
  } catch {
    return false;
  }
}

export function isHttpUrl(value: string): boolean {
  try {
    const { protocol } = new URL(value);
    return protocol === 'http:' || protocol === 'https:';
  } catch {
    return false;
  }
}

export const linkSchema = z
  .string()
  .trim()
  .max(2048)
  .refine(isSafeLink, 'Enter a full address, for example https://example.com');

export const httpUrlSchema = z
  .string()
  .trim()
  .max(2048)
  .refine(isHttpUrl, 'Enter an http:// or https:// address');

/** For optional addresses, where an empty string means "not set". */
export const optionalLinkSchema = z.union([z.literal(''), linkSchema]);
export const optionalHttpUrlSchema = z.union([z.literal(''), httpUrlSchema]);

/**
 * Icon reference. The prefix selects the source:
 * `lucide:house`, `si:github`, `di:jellyfin`, `upload:<file>`, an http(s) address, or a short text or emoji.
 */
export const iconSchema = z
  .string()
  .trim()
  .max(2048)
  .refine(
    (value) =>
      value === '' ||
      /^(lucide|si|di):[a-z0-9-]+$/.test(value) ||
      /^upload:[a-z0-9-]+\.(svg|png|jpg|webp|gif|ico)$/.test(value) ||
      isHttpUrl(value) ||
      (!value.includes(':') && [...value].length <= 3),
    'Use lucide:, si:, di:, upload:, an image address, or up to three characters',
  )
  .meta({
    description: 'lucide:<name>, si:<name>, di:<name>, upload:<file>, an image URL, or an emoji.',
  });
