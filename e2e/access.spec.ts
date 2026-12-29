import { expect, test } from '@playwright/test';
import { ADMIN, callApi, signIn } from './support.ts';

const password = 'e2e-viewer-password';

test('an admin adds a viewer, who can look but not change', async ({ page, browser }) => {
  await page.goto('/settings/users');
  await page.getByRole('button', { name: 'New user' }).click();
  const form = page.getByRole('dialog', { name: 'New user' });
  await form.getByLabel('Username').fill('vic');
  await form.getByLabel('Password').fill(password);
  await form.getByRole('button', { name: 'Add user' }).click();
  await expect(page.getByText('vic, never signed in')).toBeVisible();
  await callApi(page.request, 'POST', '/pages', { name: 'Staff only', visibility: 'private' });

  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const viewer = await context.newPage();
  await signIn(viewer, 'vic', password);
  await expect(viewer.getByText('Welcome to your new homepage.')).toBeVisible();
  await expect(viewer.getByRole('button', { name: 'Edit page' })).toBeHidden();
  await expect(viewer.getByRole('link', { name: 'Staff only' })).toBeHidden();

  // The settings only offer what a viewer can use.
  await viewer.goto('/settings/users');
  await expect(viewer).toHaveURL(/\/settings\/about$/);
  await viewer.goto('/p/staff-only');
  await expect(viewer.getByText('This page does not exist')).toBeVisible();

  // The server refuses on its own, no matter what the UI shows.
  const { csrfToken } = await (await context.request.get('/api/bootstrap')).json();
  const headers = { 'x-csrf-token': csrfToken };
  const attempts = [
    context.request.post('/api/pages', { headers, data: { name: 'Mine' } }),
    context.request.patch('/api/settings', { headers, data: { general: { siteTitle: 'Mine' } } }),
    context.request.get('/api/users'),
    context.request.get('/api/backups'),
  ];
  for (const attempt of attempts) expect((await attempt).status()).toBe(403);
  expect((await context.request.get('/api/pages/staff-only')).status()).toBe(404);
  await context.close();
});

test('a wrong password is refused, and signing out ends the session', async ({ browser }) => {
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const page = await context.newPage();
  await signIn(page, ADMIN.username, 'wrong-password');
  await expect(page.getByRole('alert')).toBeVisible();
  await signIn(page, ADMIN.username, ADMIN.password);
  await expect(page.getByRole('button', { name: 'Edit page' })).toBeVisible();

  await page.getByRole('button', { name: /^Account/ }).click();
  await page.getByRole('menuitem', { name: 'Sign out' }).click();
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  expect((await context.request.get('/api/users')).status()).toBe(401);
  await context.close();
});

test('a public page is visible without signing in', async ({ page, browser }) => {
  const { id } = await callApi(page.request, 'POST', '/pages', {
    name: 'Status',
    visibility: 'public',
  });
  await callApi(page.request, 'POST', `/pages/${id}/widgets`, {
    type: 'note',
    config: { text: 'Everything is **fine**.' },
  });
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const visitor = await context.newPage();
  await visitor.goto('/');
  await expect(visitor.getByText('Everything is fine.')).toBeVisible();
  await expect(visitor.getByRole('link', { name: 'Home', exact: true })).toBeHidden();
  await expect(visitor.getByRole('link', { name: 'Sign in' })).toBeVisible();
  await context.close();
  await callApi(page.request, 'DELETE', `/pages/${id}`);
});
