import type { AlertRuleConfig, MaintenanceConfig } from './alerts.ts';
import type { BookmarkGroupConfig } from './bookmarks.ts';
import type { ChannelConfigEntry } from './channels.ts';
import type { Check, ServiceStatus } from './checks.ts';
import type { PageInput, Placement, Visibility } from './pages.ts';
import type { Permission, Role } from './roles.ts';
import type { ServiceConfig } from './services.ts';
import type { Settings } from './settings.ts';

/** `file` means the item is defined in config.yaml and cannot be changed in the UI. */
export type Source = 'ui' | 'file';
export type Managed<T> = T & { source: Source };

export interface ApiError {
  error: string;
  /** Messages per field, keyed by dotted path. */
  fields?: Record<string, string>;
}

export interface CurrentUser {
  username: string;
  displayName: string;
  role: Role;
  permissions: Permission[];
}

export interface PageSummary {
  id: string;
  name: string;
  icon: string;
  visibility: Visibility;
  source: Source;
}

export interface Bootstrap {
  version: string;
  needsSetup: boolean;
  user: CurrentUser | null;
  csrfToken: string | null;
  /** Changes with every live event, see LiveEvent. */
  revision: string;
  general: Settings['general'];
  appearance: Omit<Settings['appearance'], 'customCss'>;
  /** Changes when the custom CSS changes. Null without custom CSS. */
  customCssVersion: string | null;
  pages: PageSummary[];
}

export interface WidgetView extends Placement {
  id: string;
  pageId: string;
  type: string;
  title: string;
  config: Record<string, unknown>;
}

export type PageDetail = Managed<PageInput> & { id: string; widgets: WidgetView[] };

/** A service as visitors see it. `check` is only present for users who can edit content. */
export type ServiceView = Managed<Omit<ServiceConfig, 'check'>> & {
  check?: Check;
  status: ServiceStatus;
};

export type BookmarkGroupView = Managed<BookmarkGroupConfig>;
export type AlertRuleView = Managed<AlertRuleConfig>;
export type MaintenanceView = Managed<MaintenanceConfig> & { active: boolean };
export type ChannelView = Managed<ChannelConfigEntry>;

export interface UserView {
  id: string;
  username: string;
  displayName: string;
  role: Role;
  disabled: boolean;
  hasPassword: boolean;
  lastLoginAt: number | null;
  createdAt: number;
  source: Source;
}

export interface SettingsView {
  values: Settings;
  /** Dotted keys that are set in config.yaml, for example "general.siteTitle". */
  managedKeys: string[];
}

export type HistoryRange = 'day' | 'week' | 'month';

export interface HistoryBucket {
  at: number;
  total: number;
  up: number;
  latencyMs: number | null;
}

export interface ServiceHistory {
  range: HistoryRange;
  buckets: HistoryBucket[];
  events: { at: number; state: 'up' | 'down'; message: string | null }[];
}

export interface NotificationView {
  id: number;
  createdAt: number;
  sentAt: number | null;
  event: 'down' | 'recovery' | 'test';
  title: string;
  channelName: string;
  status: 'pending' | 'sending' | 'sent' | 'failed';
  error: string | null;
}

export interface AuditEntry {
  id: number;
  at: number;
  username: string | null;
  action: string;
  target: string | null;
  detail: string | null;
  ip: string | null;
}

export interface BackupView {
  name: string;
  size: number;
  createdAt: number;
  kind: 'manual' | 'scheduled' | 'before-restore' | 'uploaded';
}

export interface ConfigFileStatus {
  path: string;
  exists: boolean;
  loadedAt: number | null;
  /** Problems that kept the file from being applied. */
  errors: string[];
}

export interface ImportSummary {
  applied: boolean;
  counts: Record<string, { created: number; updated: number; removed: number }>;
  /** Things to know about, such as channels that need their secrets again. */
  warnings: string[];
}

export interface DockerContainer {
  id: string;
  name: string;
  image: string;
  state: string;
  /** A service proposed from the container's labels and ports. */
  suggestion: { name: string; url: string; icon: string; group: string; description: string };
  alreadyAdded: boolean;
}

/** Events on the /api/events stream. */
export type LiveEvent =
  /** The first message of a stream. The client reloads if its data has another revision. */
  | { type: 'hello'; revision: string }
  | { type: 'service'; id: string; status: ServiceStatus }
  /** Something else changed. The client reloads the listed areas. */
  | { type: 'changed'; areas: ChangeArea[] };

export type ChangeArea =
  | 'bootstrap'
  | 'pages'
  | 'services'
  | 'bookmarks'
  | 'alerts'
  | 'channels'
  | 'users'
  | 'settings'
  | 'backups'
  | 'notifications';
