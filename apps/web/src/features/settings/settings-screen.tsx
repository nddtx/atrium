import type { Permission } from '@atrium/shared';
import clsx from 'clsx';
import {
  Archive,
  Bell,
  Bookmark,
  FileText,
  Info,
  LayoutDashboard,
  LayoutGrid,
  type LucideIcon,
  Palette,
  Send,
  Server,
  SlidersHorizontal,
  Users,
} from 'lucide-react';
import type { ComponentType } from 'react';
import { Navigate, NavLink, useParams } from 'react-router';
import { useBootstrap } from '../../lib/queries.ts';
import { Layout } from '../shell/layout.tsx';
import { AboutSection } from './about-section.tsx';
import { AlertsSection } from './alerts-section.tsx';
import { AppearanceSection } from './appearance-section.tsx';
import { AuditSection } from './audit-section.tsx';
import { BackupSection } from './backup-section.tsx';
import { BookmarksSection } from './bookmarks-section.tsx';
import { GeneralSection } from './general-section.tsx';
import { NotificationsSection } from './notifications-section.tsx';
import { PagesSection } from './pages-section.tsx';
import { ServicesSection } from './services-section.tsx';
import { UsersSection } from './users-section.tsx';
import { WidgetsSection } from './widgets-section.tsx';

interface SectionEntry {
  id: string;
  label: string;
  icon: LucideIcon;
  component: ComponentType;
  /** Who can open it. Everyone who is signed in, if left out. */
  permission?: Permission;
}

const sections: SectionEntry[] = [
  {
    id: 'general',
    label: 'General',
    icon: SlidersHorizontal,
    component: GeneralSection,
    permission: 'settings.manage',
  },
  {
    id: 'pages',
    label: 'Pages',
    icon: LayoutDashboard,
    component: PagesSection,
    permission: 'content.edit',
  },
  {
    id: 'services',
    label: 'Services',
    icon: Server,
    component: ServicesSection,
    permission: 'content.edit',
  },
  {
    id: 'bookmarks',
    label: 'Bookmarks',
    icon: Bookmark,
    component: BookmarksSection,
    permission: 'content.edit',
  },
  {
    id: 'widgets',
    label: 'Widgets',
    icon: LayoutGrid,
    component: WidgetsSection,
    permission: 'content.edit',
  },
  {
    id: 'alerts',
    label: 'Alerts',
    icon: Bell,
    component: AlertsSection,
    permission: 'alerts.manage',
  },
  {
    id: 'notifications',
    label: 'Notifications',
    icon: Send,
    component: NotificationsSection,
    permission: 'alerts.manage',
  },
  {
    id: 'users',
    label: 'Users',
    icon: Users,
    component: UsersSection,
    permission: 'users.manage',
  },
  {
    id: 'appearance',
    label: 'Appearance',
    icon: Palette,
    component: AppearanceSection,
    permission: 'settings.manage',
  },
  {
    id: 'backup',
    label: 'Backup',
    icon: Archive,
    component: BackupSection,
    permission: 'backups.manage',
  },
  {
    id: 'audit',
    label: 'Audit log',
    icon: FileText,
    component: AuditSection,
    permission: 'audit.view',
  },
  { id: 'about', label: 'About', icon: Info, component: AboutSection },
];

export default function SettingsScreen() {
  const { section } = useParams();
  const { user } = useBootstrap();
  const allowed = sections.filter(
    ({ permission }) => !permission || user?.permissions.includes(permission),
  );
  const current = allowed.find(({ id }) => id === section);
  if (!current) return <Navigate to={`/settings/${allowed[0]?.id}`} replace />;
  const Content = current.component;

  return (
    <Layout>
      <div className="mx-auto grid max-w-5xl grid-cols-[minmax(0,1fr)] gap-6 md:grid-cols-[12rem_minmax(0,1fr)]">
        <nav aria-label="Settings">
          <ul className="scroll-area flex gap-1 md:sticky md:top-20 md:flex-col">
            {allowed.map(({ id, label, icon: Icon }) => (
              <li key={id}>
                <NavLink
                  to={`/settings/${id}`}
                  className={({ isActive }) =>
                    clsx(
                      'flex items-center gap-2.5 rounded-control px-3 py-1.5 text-sm whitespace-nowrap -outline-offset-2',
                      isActive
                        ? 'bg-surface font-semibold text-accent-text shadow-card'
                        : 'text-muted hover:bg-surface hover:text-ink',
                    )
                  }
                >
                  <Icon size={16} aria-hidden /> {label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        <div className="flex min-w-0 flex-col gap-5">
          <h1 className="sr-only">Settings: {current.label}</h1>
          <Content key={current.id} />
        </div>
      </div>
    </Layout>
  );
}
