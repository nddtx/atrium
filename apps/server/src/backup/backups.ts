import { randomUUID } from 'node:crypto';
import { createWriteStream, existsSync } from 'node:fs';
import {
  cp,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rename,
  rm,
  stat,
  writeFile,
} from 'node:fs/promises';
import path from 'node:path';
import type { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { BackupView } from '@atrium/shared';
import * as tar from 'tar';
import { z } from 'zod';
import { DATABASE_FILE, type Database } from '../db/client.ts';
import { copyDatabaseFrom, migrationCount, prepareRestoredDatabase } from '../db/restore.ts';
import { HttpError, notFound } from '../lib/errors.ts';

const NAME =
  /^atrium-(\d{4}-\d{2}-\d{2}T\d{6}Z)-(manual|scheduled|before-restore|uploaded)\.tar\.gz$/;

const manifestSchema = z.object({
  app: z.literal('atrium'),
  format: z.literal(1),
  createdAt: z.string(),
  version: z.string(),
  migrations: z.number().int(),
});

function parseName(name: string): Pick<BackupView, 'kind' | 'createdAt'> | null {
  const match = NAME.exec(name);
  if (!match?.[1]) return null;
  const iso = match[1].replace(/T(\d{2})(\d{2})(\d{2})Z/, 'T$1:$2:$3Z');
  return { createdAt: Date.parse(iso), kind: match[2] as BackupView['kind'] };
}

/**
 * Creates, lists and restores backups. A backup is a .tar.gz archive with the database, the
 * uploaded icons and config.yaml. The encryption key is left out on purpose: whoever gets hold of
 * a backup cannot read the stored secrets.
 */
export class Backups {
  readonly #db: Database;
  readonly #dataDir: string;
  readonly #configFile: string;
  readonly #version: string;

  constructor(options: { db: Database; dataDir: string; configFile: string; version: string }) {
    this.#db = options.db;
    this.#dataDir = options.dataDir;
    this.#configFile = options.configFile;
    this.#version = options.version;
  }

  get #folder(): string {
    return path.join(this.#dataDir, 'backups');
  }

  /** Newest first. */
  async list(): Promise<BackupView[]> {
    const names = existsSync(this.#folder) ? await readdir(this.#folder) : [];
    const backups: BackupView[] = [];
    for (const name of names) {
      const info = parseName(name);
      if (!info) continue;
      const { size } = await stat(path.join(this.#folder, name));
      backups.push({ name, size, ...info });
    }
    return backups.sort((a, b) => b.createdAt - a.createdAt || b.name.localeCompare(a.name));
  }

  /** The path of an existing backup. Only accepts names in the exact format of `list`. */
  resolve(name: string): string {
    const file = path.join(this.#folder, name);
    if (!parseName(name) || !existsSync(file)) throw notFound('Backup');
    return file;
  }

  async create(kind: BackupView['kind']): Promise<string> {
    return this.#withStaging(async (staging) => {
      await this.#db.$client.backup(path.join(staging, DATABASE_FILE));
      const uploads = path.join(this.#dataDir, 'uploads');
      if (existsSync(uploads))
        await cp(uploads, path.join(staging, 'uploads'), { recursive: true });
      if (existsSync(this.#configFile)) {
        await cp(this.#configFile, path.join(staging, 'config.yaml'));
      }
      const manifest: z.infer<typeof manifestSchema> = {
        app: 'atrium',
        format: 1,
        createdAt: new Date().toISOString(),
        version: this.#version,
        migrations: migrationCount(this.#db),
      };
      await writeFile(path.join(staging, 'manifest.json'), JSON.stringify(manifest, null, 2));

      const target = this.#newFile(kind);
      const partial = `${target}.part`;
      await tar.create({ gzip: true, portable: true, file: partial, cwd: staging }, ['.']);
      await rename(partial, target);
      return path.basename(target);
    });
  }

  /** Stores an uploaded archive after checking that it is a backup. */
  async upload(content: Readable): Promise<string> {
    return this.#withStaging(async (staging) => {
      const archive = path.join(staging, 'upload.tar.gz');
      await pipeline(content, createWriteStream(archive));
      await this.#extract(archive, path.join(staging, 'content'));
      const target = this.#newFile('uploaded');
      await rename(archive, target);
      return path.basename(target);
    });
  }

  async remove(name: string): Promise<void> {
    await rm(this.resolve(name));
  }

  /** Deletes the oldest scheduled backups. Others are only deleted by hand. */
  async prune(keep: number): Promise<void> {
    const scheduled = (await this.list()).filter((backup) => backup.kind === 'scheduled');
    for (const backup of scheduled.slice(keep)) await this.remove(backup.name);
  }

  /**
   * Replaces the database content and the uploaded icons with those of a backup.
   * The current state is saved as a new backup first. The caller must have stopped the scheduler.
   * Returns true if the archive also holds a config.yaml, which is never written back.
   */
  async restore(name: string): Promise<{ hasConfigFile: boolean }> {
    const archive = this.resolve(name);
    return this.#withStaging(async (staging) => {
      const content = path.join(staging, 'content');
      await this.#extract(archive, content);
      const database = path.join(content, DATABASE_FILE);
      prepareRestoredDatabase(database);
      await this.create('before-restore');

      copyDatabaseFrom(this.#db, database);
      const uploads = path.join(this.#dataDir, 'uploads');
      await rm(uploads, { recursive: true, force: true });
      if (existsSync(path.join(content, 'uploads'))) {
        await cp(path.join(content, 'uploads'), uploads, { recursive: true });
      }
      return { hasConfigFile: existsSync(path.join(content, 'config.yaml')) };
    });
  }

  /** Unpacks an archive and checks its manifest. */
  async #extract(archive: string, target: string): Promise<void> {
    await mkdir(target, { recursive: true });
    const invalid = new HttpError(400, 'This file is not an Atrium backup');
    try {
      await tar.extract({
        file: archive,
        cwd: target,
        strict: true,
        filter: (_, entry) => 'type' in entry && ['File', 'Directory'].includes(String(entry.type)),
      });
    } catch {
      throw invalid;
    }
    const manifestFile = path.join(target, 'manifest.json');
    if (!existsSync(manifestFile) || !existsSync(path.join(target, DATABASE_FILE))) throw invalid;
    let json: unknown;
    try {
      json = JSON.parse(await readFile(manifestFile, 'utf8'));
    } catch {
      throw invalid;
    }
    const manifest = manifestSchema.safeParse(json);
    if (!manifest.success) throw invalid;
    if (manifest.data.migrations > migrationCount(this.#db)) {
      throw new HttpError(
        400,
        `This backup was made with a newer version (${manifest.data.version}). Update Atrium first.`,
      );
    }
  }

  #newFile(kind: BackupView['kind']): string {
    for (let at = Date.now(); ; at += 1000) {
      const stamp = new Date(at).toISOString().slice(0, 19).replaceAll(':', '');
      const file = path.join(this.#folder, `atrium-${stamp}Z-${kind}.tar.gz`);
      if (!existsSync(file)) return file;
    }
  }

  /** Runs `work` with a temporary folder next to the backups, so that renames stay on one disk. */
  async #withStaging<T>(work: (folder: string) => Promise<T>): Promise<T> {
    await mkdir(this.#folder, { recursive: true });
    const staging = await mkdtemp(path.join(this.#folder, `.staging-${randomUUID().slice(0, 8)}-`));
    try {
      return await work(staging);
    } finally {
      await rm(staging, { recursive: true, force: true });
    }
  }
}
