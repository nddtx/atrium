import { createHash } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import type { ChangeArea } from '@atrium/shared';
import type { FastifyBaseLogger, FastifyRequest } from 'fastify';
import { Access } from './access.ts';
import { LoginLimiter } from './auth/login-limiter.ts';
import { type CredentialProvider, LocalPasswordProvider } from './auth/providers.ts';
import { SessionManager } from './auth/sessions.ts';
import { Backups } from './backup/backups.ts';
import type { runCheck } from './checks/run-check.ts';
import { ConfigApplier } from './config-file/apply.ts';
import { ConfigFile } from './config-file/config-file.ts';
import { DATABASE_FILE, openDatabase } from './db/client.ts';
import { createStores } from './db/stores/index.ts';
import { DockerDiscovery } from './docker/discovery.ts';
import type { Env } from './env.ts';
import { IconLibrary } from './icons/library.ts';
import { EventBus } from './lib/event-bus.ts';
import { SecretBox } from './lib/secret-box.ts';
import { SecretConfig } from './lib/secret-config.ts';
import { Housekeeping } from './monitor/housekeeping.ts';
import { Scheduler } from './monitor/scheduler.ts';
import { StatusReader } from './monitor/status.ts';
import { NotificationDispatcher } from './notifications/dispatcher.ts';
import type { sendNotification } from './notifications/send.ts';
import { SettingsService } from './settings.ts';
import { WidgetData } from './widgets/widget-data.ts';

/** Replacements for the parts that talk to the network. Used by tests. */
export interface Overrides {
  runCheck?: typeof runCheck;
  sendNotification?: typeof sendNotification;
}

/** Creates every part of the server once and connects them. Routes receive the result. */
export function createContext(
  env: Env,
  version: string,
  log: FastifyBaseLogger,
  overrides: Overrides = {},
) {
  mkdirSync(env.dataDir, { recursive: true });
  const db = openDatabase(path.join(env.dataDir, DATABASE_FILE));
  const stores = createStores(db);
  const secrets = new SecretConfig(SecretBox.load(env.dataDir, env.secretKey));
  const settings = new SettingsService(stores);
  const events = new EventBus();
  const status = new StatusReader(stores, settings);
  const credentials: CredentialProvider = new LocalPasswordProvider(stores);
  const dispatcher = new NotificationDispatcher({
    stores,
    secrets,
    events,
    log,
    ...(overrides.sendNotification && { send: overrides.sendNotification }),
  });
  const scheduler = new Scheduler({
    stores,
    status,
    events,
    dispatcher,
    log,
    ...(overrides.runCheck && { run: overrides.runCheck }),
  });
  const backups = new Backups({ db, dataDir: env.dataDir, configFile: env.configFile, version });
  const applier = new ConfigApplier(stores, settings, secrets);

  /** Call this after changing data: it updates the scheduler and tells open browsers to reload. */
  function changed(...areas: ChangeArea[]): void {
    if (areas.includes('services')) scheduler.reload();
    events.changed(...areas);
  }

  /** Call this after replacing large parts of the data. */
  function everythingChanged(): void {
    settings.invalidate();
    changed(
      'bootstrap',
      'pages',
      'services',
      'bookmarks',
      'alerts',
      'channels',
      'users',
      'settings',
      'notifications',
    );
  }

  const configFile = new ConfigFile({
    path: env.configFile,
    applier,
    log,
    onApplied: everythingChanged,
  });
  const housekeeping = new Housekeeping({ stores, settings, backups, events, log });

  return {
    env,
    version,
    log,
    stores,
    secrets,
    settings,
    events,
    status,
    dispatcher,
    scheduler,
    backups,
    applier,
    configFile,
    housekeeping,
    credentials,
    access: new Access(stores),
    sessions: new SessionManager(stores, env.sessionDays),
    loginLimiter: new LoginLimiter(),
    widgetData: new WidgetData(secrets, env.dataDir),
    icons: new IconLibrary(env.dataDir, log),
    docker: env.dockerDiscovery ? new DockerDiscovery(env.dockerSocket) : null,
    changed,
    everythingChanged,

    /** Changes with the custom CSS, so browsers fetch the new version. Null without custom CSS. */
    customCssVersion(): string | null {
      const { customCss } = settings.values.appearance;
      if (!customCss.trim()) return null;
      return createHash('sha256').update(customCss).digest('hex').slice(0, 12);
    },

    /** Writes an administrative action to the audit log. Never pass secrets as `detail`. */
    audit(request: FastifyRequest, action: string, target?: string, detail?: string): void {
      stores.audit.add({
        at: Date.now(),
        username: request.session?.user.username ?? null,
        action,
        target: target ?? null,
        detail: detail ?? null,
        ip: request.ip,
      });
    },

    async start(): Promise<void> {
      await configFile.start();
      dispatcher.start();
      scheduler.start();
      housekeeping.start();
    },

    async stop(): Promise<void> {
      housekeeping.stop();
      await configFile.stop();
      await scheduler.stop();
      await dispatcher.stop();
      db.$client.close();
    },
  };
}

export type AppContext = ReturnType<typeof createContext>;
