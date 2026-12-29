import type {
  Check,
  MaintenanceSchedule,
  PageInput,
  Role,
  ServiceInput,
  Source,
  Visibility,
} from '@atrium/shared';
import { index, integer, primaryKey, sqliteTable, text } from 'drizzle-orm/sqlite-core';

/*
 * After changing this file, run `npm run db:generate` and commit the new migration.
 * Times are Unix milliseconds.
 */

const source = () => text('source').$type<Source>().notNull().default('ui');
const flag = (name: string) => integer(name, { mode: 'boolean' });
const json = <T>(name: string) => text(name, { mode: 'json' }).$type<T>();

export const users = sqliteTable('users', {
  id: text('id').primaryKey(),
  username: text('username').notNull().unique(),
  displayName: text('display_name').notNull().default(''),
  role: text('role').$type<Role>().notNull(),
  /** Null until an admin sets a password, for example after an import. */
  passwordHash: text('password_hash'),
  disabled: flag('disabled').notNull().default(false),
  source: source(),
  createdAt: integer('created_at').notNull(),
  lastLoginAt: integer('last_login_at'),
});

export const sessions = sqliteTable('sessions', {
  /** SHA-256 of the token in the cookie, so a leaked database does not leak sessions. */
  id: text('id').primaryKey(),
  userId: text('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  csrfToken: text('csrf_token').notNull(),
  createdAt: integer('created_at').notNull(),
  expiresAt: integer('expires_at').notNull(),
});

export const auditLog = sqliteTable(
  'audit_log',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    at: integer('at').notNull(),
    username: text('username'),
    action: text('action').notNull(),
    target: text('target'),
    detail: text('detail'),
    ip: text('ip'),
  },
  (table) => [index('audit_log_at').on(table.at)],
);

/** One row per key and source. A `file` row wins over the `ui` row, and removing it reveals the `ui` value again. */
export const settings = sqliteTable(
  'settings',
  {
    key: text('key').notNull(),
    source: source(),
    value: json<unknown>('value').notNull(),
  },
  (table) => [primaryKey({ columns: [table.key, table.source] })],
);

/** Small facts the server remembers, such as the time of the last scheduled backup. */
export const meta = sqliteTable('meta', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
});

export const pages = sqliteTable('pages', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  icon: text('icon').notNull(),
  position: integer('position').notNull(),
  visibility: text('visibility').$type<Visibility>().notNull(),
  allowedUsers: json<PageInput['allowedUsers']>('allowed_users').notNull(),
  source: source(),
});

export const widgets = sqliteTable(
  'widgets',
  {
    id: text('id').primaryKey(),
    pageId: text('page_id')
      .notNull()
      .references(() => pages.id, { onDelete: 'cascade' }),
    type: text('type').notNull(),
    title: text('title').notNull(),
    x: integer('x').notNull(),
    y: integer('y').notNull(),
    w: integer('w').notNull(),
    h: integer('h').notNull(),
    config: json<Record<string, unknown>>('config').notNull(),
    /** Encrypted JSON object with the secret config keys. */
    secrets: text('secrets'),
  },
  (table) => [index('widgets_page').on(table.pageId)],
);

export const services = sqliteTable('services', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  url: text('url').notNull(),
  icon: text('icon').notNull(),
  description: text('description').notNull(),
  group: text('group').notNull(),
  tags: json<string[]>('tags').notNull(),
  kind: text('kind').$type<ServiceInput['kind']>().notNull(),
  check: json<Check>('check').notNull(),
  position: integer('position').notNull(),
  source: source(),
});

export const serviceState = sqliteTable('service_state', {
  serviceId: text('service_id')
    .primaryKey()
    .references(() => services.id, { onDelete: 'cascade' }),
  state: text('state').$type<'up' | 'down'>().notNull(),
  since: integer('since').notNull(),
  lastCheckAt: integer('last_check_at').notNull(),
  latencyMs: integer('latency_ms'),
  message: text('message').notNull(),
});

export const checkResults = sqliteTable(
  'check_results',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    serviceId: text('service_id')
      .notNull()
      .references(() => services.id, { onDelete: 'cascade' }),
    at: integer('at').notNull(),
    ok: flag('ok').notNull(),
    latencyMs: integer('latency_ms'),
  },
  (table) => [
    index('check_results_service_at').on(table.serviceId, table.at),
    index('check_results_at').on(table.at),
  ],
);

/** Totals per hour. Uptime percentages come from here, so raw results can be deleted early. */
export const checkHourly = sqliteTable(
  'check_hourly',
  {
    serviceId: text('service_id')
      .notNull()
      .references(() => services.id, { onDelete: 'cascade' }),
    /** Start of the hour. */
    hour: integer('hour').notNull(),
    total: integer('total').notNull(),
    up: integer('up').notNull(),
    /** Sum of the latencies of successful checks. */
    latencySum: integer('latency_sum').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.serviceId, table.hour] }),
    index('check_hourly_hour').on(table.hour),
  ],
);

export const serviceEvents = sqliteTable(
  'service_events',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    serviceId: text('service_id')
      .notNull()
      .references(() => services.id, { onDelete: 'cascade' }),
    at: integer('at').notNull(),
    state: text('state').$type<'up' | 'down'>().notNull(),
    message: text('message').notNull(),
  },
  (table) => [index('service_events_service_at').on(table.serviceId, table.at)],
);

export const bookmarkGroups = sqliteTable('bookmark_groups', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  icon: text('icon').notNull(),
  links:
    json<{ name: string; url: string; icon: string; description: string; favorite: boolean }[]>(
      'links',
    ).notNull(),
  position: integer('position').notNull(),
  source: source(),
});

export const channels = sqliteTable('channels', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  type: text('type').notNull(),
  enabled: flag('enabled').notNull(),
  config: json<Record<string, unknown>>('config').notNull(),
  secrets: text('secrets'),
  position: integer('position').notNull(),
  source: source(),
});

export const alertRules = sqliteTable('alert_rules', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  enabled: flag('enabled').notNull(),
  services: json<string[]>('services').notNull(),
  channels: json<string[]>('channels').notNull(),
  failureThreshold: integer('failure_threshold').notNull(),
  notifyRecovery: flag('notify_recovery').notNull(),
  cooldownMinutes: integer('cooldown_minutes').notNull(),
  position: integer('position').notNull(),
  source: source(),
});

/** Where each rule stands for each service. Stored, so a restart does not repeat alerts. */
export const alertState = sqliteTable(
  'alert_state',
  {
    ruleId: text('rule_id')
      .notNull()
      .references(() => alertRules.id, { onDelete: 'cascade' }),
    serviceId: text('service_id')
      .notNull()
      .references(() => services.id, { onDelete: 'cascade' }),
    failures: integer('failures').notNull(),
    notified: flag('notified').notNull(),
    lastAlertAt: integer('last_alert_at'),
  },
  (table) => [primaryKey({ columns: [table.ruleId, table.serviceId] })],
);

export const maintenanceWindows = sqliteTable('maintenance_windows', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  enabled: flag('enabled').notNull(),
  services: json<string[]>('services').notNull(),
  schedule: json<MaintenanceSchedule>('schedule').notNull(),
  position: integer('position').notNull(),
  source: source(),
});

/** Outbox and delivery log. Rows are queued together with the alert state change that caused them. */
export const notifications = sqliteTable(
  'notifications',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    createdAt: integer('created_at').notNull(),
    channelId: text('channel_id').notNull(),
    channelName: text('channel_name').notNull(),
    event: text('event').$type<'down' | 'recovery'>().notNull(),
    title: text('title').notNull(),
    /** The rendered message and the service it is about. */
    payload: json<Record<string, unknown>>('payload').notNull(),
    status: text('status').$type<'pending' | 'sending' | 'sent' | 'failed'>().notNull(),
    attempts: integer('attempts').notNull().default(0),
    nextAttemptAt: integer('next_attempt_at').notNull(),
    sentAt: integer('sent_at'),
    error: text('error'),
  },
  (table) => [index('notifications_status').on(table.status, table.nextAttemptAt)],
);
