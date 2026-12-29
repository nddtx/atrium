import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { slugify } from '@atrium/shared';
import type { FastifyBaseLogger } from 'fastify';
import { errorMessage, HttpError, notFound } from '../lib/errors.ts';
import { outboundRequest } from '../lib/outbound.ts';
import { DAY, HOUR } from '../lib/time.ts';

export interface IconFile {
  body: Buffer;
  contentType: string;
}
export interface IconMatch {
  /** The value to store, for example "si:github". */
  icon: string;
  label: string;
}
interface IndexEntry extends IconMatch {
  /** Lowercase text to search in. */
  search: string;
}

const DASHBOARD_ICONS = 'https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons';
const MAX_UPLOAD = 1_000_000;

const contentTypes: Record<string, string> = {
  svg: 'image/svg+xml',
  png: 'image/png',
  jpg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
  ico: 'image/x-icon',
};

/** Detects the image type from the content, because file names and headers can lie. */
export function detectImageType(body: Buffer): string | null {
  const head = body.subarray(0, 12);
  if (head.subarray(0, 8).equals(Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'))) return 'png';
  if (head.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return 'jpg';
  if (head.toString('latin1').startsWith('GIF8')) return 'gif';
  if (head.toString('latin1', 0, 4) === 'RIFF' && head.toString('latin1', 8, 12) === 'WEBP') {
    return 'webp';
  }
  if (head.subarray(0, 4).equals(Buffer.from([0, 0, 1, 0]))) return 'ico';
  const start = body.subarray(0, 1000).toString('utf8').trimStart();
  return /^(<\?xml|<!--|<!DOCTYPE svg|<svg)/i.test(start) &&
    /<svg[\s/>]/i.test(body.toString('utf8'))
    ? 'svg'
    : null;
}

/**
 * Serves icons from four sets:
 * - `lucide` and `si` (Simple Icons) are installed as npm packages.
 * - `di` (Dashboard Icons) is downloaded on first use and then kept in the data folder.
 * - `upload` holds files that users added.
 */
export class IconLibrary {
  readonly #cacheDir: string;
  readonly #uploadDir: string;
  readonly #lucideDir: string;
  readonly #simpleIconsDir: string;
  readonly #log: FastifyBaseLogger;
  #localIndex: IndexEntry[] | undefined;
  #remoteIndex: { entries: IndexEntry[]; expiresAt: number } | undefined;

  constructor(dataDir: string, log: FastifyBaseLogger) {
    this.#cacheDir = path.join(dataDir, 'icon-cache');
    this.#uploadDir = path.join(dataDir, 'uploads');
    this.#log = log;
    const { resolve } = createRequire(import.meta.url);
    this.#lucideDir = path.dirname(resolve('lucide-static/package.json'));
    this.#simpleIconsDir = path.dirname(resolve('simple-icons'));
  }

  async read(set: string, name: string): Promise<IconFile> {
    if (!/^[a-z0-9-]+(\.[a-z]+)?$/.test(name)) throw notFound('Icon');
    switch (set) {
      case 'lucide':
        return this.#readFile(path.join(this.#lucideDir, 'icons', `${name}.svg`));
      case 'si':
        return this.#readFile(path.join(this.#simpleIconsDir, 'icons', `${name}.svg`));
      case 'di':
        return this.#readDashboardIcon(name);
      case 'upload':
        return this.#readFile(path.join(this.#uploadDir, name));
      default:
        throw notFound('Icon');
    }
  }

  /** Finds icons whose name contains every word of the query. Better matches come first. */
  async search(query: string, limit = 80): Promise<IconMatch[]> {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    const entries = [...(await this.#dashboardIndex()), ...this.#packagedIndex()];
    const rank = ({ icon }: IndexEntry) => {
      const name = icon.slice(icon.indexOf(':') + 1);
      if (name === words[0]) return 0;
      return name.startsWith(words[0] ?? '') ? 1 : 2;
    };
    return entries
      .filter((entry) => words.every((word) => entry.search.includes(word)))
      .sort((a, b) => rank(a) - rank(b))
      .slice(0, limit)
      .map(({ icon, label }) => ({ icon, label }));
  }

  /** Stores an uploaded image and returns its icon reference. */
  async upload(fileName: string, body: Buffer): Promise<string> {
    if (body.length > MAX_UPLOAD) throw new HttpError(413, 'Icons can be at most 1 MB');
    const type = detectImageType(body);
    if (!type) throw new HttpError(400, 'Use an SVG, PNG, JPEG, WebP, GIF or ICO image');
    const hash = createHash('sha256').update(body).digest('hex').slice(0, 10);
    const name = `${slugify(path.parse(fileName).name) || 'icon'}-${hash}.${type}`;
    await mkdir(this.#uploadDir, { recursive: true });
    await writeFile(path.join(this.#uploadDir, name), body);
    return `upload:${name}`;
  }

  async #readFile(file: string): Promise<IconFile> {
    const contentType = contentTypes[path.extname(file).slice(1)];
    if (!contentType) throw notFound('Icon');
    try {
      return { body: await readFile(file), contentType };
    } catch {
      throw notFound('Icon');
    }
  }

  async #readDashboardIcon(name: string): Promise<IconFile> {
    for (const type of ['svg', 'png']) {
      const cached = path.join(this.#cacheDir, `${name}.${type}`);
      if (existsSync(cached)) return this.#readFile(cached);
    }
    for (const type of ['svg', 'png']) {
      const response = await outboundRequest(`${DASHBOARD_ICONS}/${type}/${name}.${type}`, {
        rejectLargeBody: true,
      }).catch((error) => {
        throw new HttpError(502, `Could not download the icon: ${errorMessage(error)}`);
      });
      if (response.status !== 200 || detectImageType(response.body) !== type) continue;
      await mkdir(this.#cacheDir, { recursive: true });
      await writeFile(path.join(this.#cacheDir, `${name}.${type}`), response.body);
      return { body: response.body, contentType: contentTypes[type] as string };
    }
    throw notFound('Icon');
  }

  #packagedIndex(): IndexEntry[] {
    this.#localIndex ??= [...this.#simpleIconsIndex(), ...this.#lucideIndex()];
    return this.#localIndex;
  }

  #simpleIconsIndex(): IndexEntry[] {
    const file = path.join(this.#simpleIconsDir, 'data', 'simple-icons.json');
    const icons = JSON.parse(readFileSync(file, 'utf8')) as { title: string; slug: string }[];
    return icons.map(({ title, slug }) => ({
      icon: `si:${slug}`,
      label: title,
      search: `${slug} ${title.toLowerCase()}`,
    }));
  }

  #lucideIndex(): IndexEntry[] {
    const file = path.join(this.#lucideDir, 'tags.json');
    const tags = JSON.parse(readFileSync(file, 'utf8')) as Record<string, string[]>;
    return Object.entries(tags).map(([name, words]) => ({
      icon: `lucide:${name}`,
      label: name.replaceAll('-', ' '),
      search: `${name} ${words.join(' ').toLowerCase()}`,
    }));
  }

  /** The list of Dashboard Icons. Without internet access, search works with the packaged icons only. */
  async #dashboardIndex(): Promise<IndexEntry[]> {
    const now = Date.now();
    if (this.#remoteIndex && this.#remoteIndex.expiresAt > now) return this.#remoteIndex.entries;
    try {
      const response = await outboundRequest(`${DASHBOARD_ICONS}/tree.json`, {
        timeoutMs: 5000,
        maxBytes: 5_000_000,
      });
      const tree = JSON.parse(response.body.toString('utf8')) as { svg: string[]; png: string[] };
      const names = new Set([...tree.svg, ...tree.png].map((file) => path.parse(file).name));
      const entries = [...names].map((name) => ({
        icon: `di:${name}`,
        label: name.replaceAll('-', ' '),
        search: name,
      }));
      this.#remoteIndex = { entries, expiresAt: now + DAY };
    } catch (error) {
      this.#log.warn({ err: error }, 'Could not load the list of Dashboard Icons');
      this.#remoteIndex = { entries: this.#remoteIndex?.entries ?? [], expiresAt: now + HOUR };
    }
    return this.#remoteIndex.entries;
  }
}
