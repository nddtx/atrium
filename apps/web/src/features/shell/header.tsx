import clsx from 'clsx';
import {
  CircleUser,
  KeyRound,
  LogIn,
  LogOut,
  Monitor,
  Moon,
  Search,
  Settings,
  Sun,
} from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router';
import { api } from '../../lib/api.ts';
import { queryClient, useBootstrap } from '../../lib/queries.ts';
import { chooseTheme, useThemeChoice } from '../../lib/theme.ts';
import { AppIcon } from '../../ui/app-icon.tsx';
import { IconButton } from '../../ui/button.tsx';
import { Menu } from '../../ui/menu.tsx';
import { toast } from '../../ui/toast.tsx';
import { PasswordDialog } from '../auth/password-dialog.tsx';
import { Logo } from './logo.tsx';

const iconButton =
  'inline-flex size-9 items-center justify-center rounded-control text-muted transition-colors hover:bg-raised hover:text-ink';

interface HeaderProps {
  onSearch: () => void;
  /** Buttons for the current page, such as "Edit page". */
  actions?: ReactNode;
}

export function Header({ onSearch, actions }: HeaderProps) {
  const { general, pages } = useBootstrap();
  return (
    <header className="sticky top-0 z-20 border-line border-b bg-surface/85 backdrop-blur-md">
      <div className="mx-auto flex max-w-[120rem] flex-wrap items-center gap-x-4 px-4 sm:px-6">
        <Link to="/" className="flex h-14 min-w-0 items-center gap-2.5 font-semibold">
          <Logo className="size-6 shrink-0 text-accent-text" />
          <span className="truncate">{general.siteTitle}</span>
        </Link>
        {pages.length > 0 && (
          <nav
            aria-label="Pages"
            className="scroll-area order-last -mx-1 flex w-full gap-1 self-stretch md:order-none md:w-auto md:flex-1"
          >
            {pages.map((page) => (
              <NavLink
                key={page.id}
                to={`/p/${page.id}`}
                className={({ isActive }) =>
                  clsx(
                    'relative flex items-center gap-2 px-3 pb-3 text-sm whitespace-nowrap -outline-offset-2 md:pt-3',
                    isActive
                      ? 'font-semibold after:absolute after:inset-x-2 after:bottom-0 after:h-0.5 after:rounded-full after:bg-accent-text'
                      : 'text-muted hover:text-ink',
                  )
                }
              >
                {page.icon && <AppIcon icon={page.icon} name={page.name} className="size-4" />}
                {page.name}
              </NavLink>
            ))}
          </nav>
        )}
        <div className="ml-auto flex items-center gap-1">
          {actions}
          <IconButton icon={Search} label="Search (Ctrl+K)" onClick={onSearch} />
          <ThemeMenu />
          <UserMenu />
        </div>
      </div>
    </header>
  );
}

function ThemeMenu() {
  const choice = useThemeChoice();
  return (
    <Menu
      label="Theme"
      className={iconButton}
      trigger={
        <>
          <Sun size={18} aria-hidden className="dark:hidden" />
          <Moon size={18} aria-hidden className="hidden dark:block" />
        </>
      }
      items={[
        { label: 'Light', icon: Sun, choice: 'light' as const },
        { label: 'Dark', icon: Moon, choice: 'dark' as const },
        { label: 'Like my device', icon: Monitor, choice: 'system' as const },
        { label: 'Site default', icon: Settings, choice: null },
      ].map(({ choice: value, ...item }) => ({
        ...item,
        checked: choice === value,
        onSelect: () => chooseTheme(value),
      }))}
    />
  );
}

function UserMenu() {
  const { user } = useBootstrap();
  const navigate = useNavigate();
  const [changingPassword, setChangingPassword] = useState(false);

  if (!user) {
    return (
      <Link
        to="/login"
        className="ml-1 inline-flex min-h-9 items-center gap-2 rounded-control border border-line-strong px-3 font-medium text-sm hover:bg-raised"
      >
        <LogIn size={16} aria-hidden /> Sign in
      </Link>
    );
  }

  async function signOut() {
    try {
      await api.post('/auth/logout');
      queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== 'bootstrap' });
      await queryClient.invalidateQueries();
      navigate('/');
    } catch (error) {
      toast.error(error);
    }
  }

  return (
    <>
      <Menu
        label={`Account: ${user.displayName}`}
        className={iconButton}
        trigger={<CircleUser size={18} aria-hidden />}
        header={
          <>
            <p className="font-semibold">{user.displayName}</p>
            <p className="text-muted capitalize">{user.role}</p>
          </>
        }
        items={[
          { label: 'Settings', icon: Settings, onSelect: () => navigate('/settings') },
          {
            label: 'Change password',
            icon: KeyRound,
            onSelect: () => setChangingPassword(true),
          },
          { label: 'Sign out', icon: LogOut, onSelect: signOut },
        ]}
      />
      {changingPassword && <PasswordDialog onClose={() => setChangingPassword(false)} />}
    </>
  );
}
