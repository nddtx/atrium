import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';

async function expectNoViolations(page: Page): Promise<void> {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  const summary = violations.map(({ id, nodes }) => ({
    id,
    where: nodes.slice(0, 3).map(({ target, failureSummary }) => `${target}: ${failureSummary}`),
  }));
  expect(summary).toEqual([]);
}

const sections = [
  'general',
  'pages',
  'services',
  'bookmarks',
  'widgets',
  'alerts',
  'notifications',
  'users',
  'appearance',
  'backup',
  'audit',
  'about',
];

for (const theme of ['light', 'dark'] as const) {
  test.describe(`${theme} theme`, () => {
    test.use({ colorScheme: theme });

    test('pages and dialogs follow WCAG AA', async ({ page }) => {
      await page.goto('/p/home');
      await expect(page.getByText('Welcome to your new homepage.')).toBeVisible();
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      await expectNoViolations(page);

      await page.getByRole('button', { name: 'Edit page' }).click();
      await expectNoViolations(page);
      await page.getByRole('button', { name: 'Add card' }).click();
      await expectNoViolations(page);
      await page.getByRole('button', { name: /^Custom API/ }).click();
      await expectNoViolations(page);
    });

    test('settings follow WCAG AA', async ({ page }) => {
      test.slow();
      for (const section of sections) {
        await page.goto(`/settings/${section}`);
        await expect(page.getByRole('heading', { level: 2 }).first()).toBeVisible();
        await expectNoViolations(page);
      }
    });
  });
}
