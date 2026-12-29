import { expect, test } from '@playwright/test';
import { ADMIN, ADMIN_STATE } from './support.ts';

test('the setup wizard creates the admin account', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Set up your homepage' })).toBeVisible();

  await page.getByLabel('Name of this homepage').fill('Test Home');
  await page.getByLabel('Username').fill(ADMIN.username);
  await page.getByLabel('Display name').fill('Ada Admin');
  await page.getByLabel('Password', { exact: false }).first().fill(ADMIN.password);
  await page.getByLabel('Repeat password').fill('something-else');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('alert')).toContainText('The two passwords are different');

  await page.getByLabel('Repeat password').fill(ADMIN.password);
  await page.getByRole('button', { name: 'Create account' }).click();

  await expect(page).toHaveURL(/\/p\/home$/);
  await expect(page).toHaveTitle('Test Home');
  await expect(page.getByText('Welcome to your new homepage.')).toBeVisible();
  await page.context().storageState({ path: ADMIN_STATE });
});

test('the setup wizard cannot run twice', async ({ page, request }) => {
  const response = await request.post('/api/auth/setup', {
    data: { username: 'intruder', password: 'long-enough-password' },
  });
  expect(response.status()).toBe(409);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
});
