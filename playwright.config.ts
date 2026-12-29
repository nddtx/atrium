import { defineConfig } from '@playwright/test';
import { ADMIN_STATE, BASE_URL } from './e2e/support.ts';

/**
 * Runs against the built app: `npm run build` first. Set E2E_CHANNEL to "chrome" or "msedge" to use
 * an installed browser instead of the one from `npx playwright install chromium`.
 */
const channel = process.env.E2E_CHANNEL;

export default defineConfig({
  testDir: 'e2e',
  workers: process.env.CI ? 2 : 4,
  forbidOnly: Boolean(process.env.CI),
  // A retry would find the data that the first attempt left on the shared server.
  retries: 0,
  timeout: 30_000,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: BASE_URL,
    viewport: { width: 1280, height: 900 },
    trace: 'retain-on-failure',
    ...(channel && { channel }),
  },
  // All tests share one server. Those that change something run one after the other.
  projects: [
    { name: 'setup', testMatch: 'setup.spec.ts' },
    {
      name: 'accessibility',
      testMatch: 'accessibility.spec.ts',
      fullyParallel: true,
      dependencies: ['setup'],
      use: { storageState: ADMIN_STATE },
    },
    {
      name: 'app',
      testIgnore: ['setup.spec.ts', 'accessibility.spec.ts', 'restore.spec.ts'],
      workers: 1,
      dependencies: ['setup'],
      use: { storageState: ADMIN_STATE },
    },
    {
      name: 'restore',
      testMatch: 'restore.spec.ts',
      dependencies: ['app', 'accessibility'],
      use: { storageState: ADMIN_STATE },
    },
  ],
  webServer: {
    command: 'node e2e/start-server.ts',
    url: `${BASE_URL}/api/health`,
    reuseExistingServer: false,
  },
});
