import { expect, test } from '@playwright/test';
import { callApi } from './support.ts';

// The Playwright config runs this after all other tests, because a restore ends all sessions.
test('a backup can be created and restored', async ({ page }) => {
  await page.goto('/settings/backup');
  await page.getByRole('button', { name: 'Back up now' }).click();
  await expect(page.getByText('Backup created')).toBeVisible();
  const { id } = await callApi(page.request, 'POST', '/pages', { name: 'After the backup' });
  await page.reload();
  await expect(page.getByRole('link', { name: 'After the backup' })).toBeVisible();

  await page.getByRole('button', { name: /^Restore .*manual/ }).click();
  await page.getByRole('button', { name: 'Restore backup' }).click();
  // The restore ends all sessions, and the page from after the backup is gone.
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible({ timeout: 15_000 });
  expect((await page.request.get(`/api/pages/${id}`)).status()).toBe(404);
});
