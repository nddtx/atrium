import { lazy, useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router';
import { LoginPage } from './features/auth/login-page.tsx';
import { SetupPage } from './features/auth/setup-page.tsx';
import { PageScreen } from './features/pages/page-screen.tsx';
import { useLiveUpdates } from './lib/live.ts';
import { useBootstrap } from './lib/queries.ts';
import { applyAppearance, rememberSiteTheme } from './lib/theme.ts';

/** Most visits never open the settings, so their code is loaded on demand. */
const SettingsScreen = lazy(() => import('./features/settings/settings-screen.tsx'));

/** Loads the custom CSS of the site. The version in the address makes changes visible at once. */
function CustomCss({ version }: { version: string | null }) {
  return version ? (
    <link rel="stylesheet" href={`/api/appearance/custom.css?v=${version}`} />
  ) : null;
}

/** Opens the chosen home page, or the first page that the visitor can see. */
function HomeRedirect() {
  const { pages, general, user } = useBootstrap();
  const home = pages.find((page) => page.id === general.homePage) ?? pages[0];
  if (home) return <Navigate to={`/p/${home.id}`} replace />;
  return user ? <PageScreen /> : <Navigate to="/login" replace />;
}

function SettingsRoute() {
  const { user } = useBootstrap();
  const { pathname } = useLocation();
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(pathname)}`} replace />;
  return <SettingsScreen />;
}

export function App() {
  const { appearance, general, needsSetup, user, customCssVersion } = useBootstrap();
  useLiveUpdates(user?.username ?? null);

  useEffect(() => {
    applyAppearance(appearance);
    rememberSiteTheme(appearance.theme);
  }, [appearance]);
  useEffect(() => {
    document.title = general.siteTitle;
  }, [general.siteTitle]);

  return (
    <>
      <div className="page-background" />
      <CustomCss version={customCssVersion} />
      {needsSetup ? (
        <SetupPage />
      ) : (
        <Routes>
          <Route path="/" element={<HomeRedirect />} />
          <Route path="/p/:pageId" element={<PageScreen />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/settings/:section?" element={<SettingsRoute />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      )}
    </>
  );
}
