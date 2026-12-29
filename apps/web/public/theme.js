/* Runs before the app loads, so a dark page never flashes white. See src/lib/theme.ts. */
(() => {
  let theme = 'system';
  try {
    theme =
      localStorage.getItem('atrium-theme') || localStorage.getItem('atrium-site-theme') || theme;
  } catch {
    // Storage can be blocked. The system theme is a good default.
  }
  const dark =
    theme === 'dark' ||
    (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
})();
