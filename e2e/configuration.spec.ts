import { rmSync, writeFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { CONFIG_FILE, callApi } from './support.ts';

const yaml = `
version: 1
settings:
  general:
    siteTitle: From the file
services:
  - id: file-service
    name: Defined in YAML
    group: Files
pages:
  - id: file-page
    name: File page
    widgets:
      - id: file-card
        type: service-group
        title: From YAML
        x: 0
        y: 0
        w: 4
        h: 4
        config:
          group: Files
`;

test('config.yaml is loaded while the app runs, and its items are locked', async ({ page }) => {
  const reload = () => callApi(page.request, 'POST', '/config/reload');
  await page.goto('/settings/services');
  writeFileSync(CONFIG_FILE, yaml);
  // The app also finds the change on its own within a few seconds. This saves the wait.
  await reload();

  await expect(page.getByText('Defined in YAML')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Edit Defined in YAML' })).toBeDisabled();
  await expect(page).toHaveTitle('From the file');

  await page.goto('/settings/general');
  await expect(page.getByLabel('Site title')).toBeDisabled();
  await expect(page.getByLabel('Site title')).toHaveValue('From the file');

  await page.goto('/p/file-page');
  await expect(page.getByRole('region', { name: 'From YAML' })).toContainText('Defined in YAML');
  await expect(page.getByRole('button', { name: 'Edit page' })).toBeHidden();
  await expect(page.getByText('config.yaml')).toBeVisible();

  // A mistake keeps the last working version, and says what is wrong.
  writeFileSync(CONFIG_FILE, yaml.replace('group: Files', 'gruop: Files'));
  await reload();
  await page.goto('/settings/backup');
  await expect(page.getByText(/gruop/)).toBeVisible();
  await expect(page).toHaveTitle('From the file');

  // Without the file, its items can be handed over to the UI.
  rmSync(CONFIG_FILE);
  await reload();
  await page.reload();
  await page.getByRole('button', { name: 'Unlock the items' }).click();
  await page.goto('/settings/services');
  await expect(page.getByRole('button', { name: 'Edit Defined in YAML' })).toBeEnabled();
  await callApi(page.request, 'PATCH', '/settings', { general: { siteTitle: 'Test Home' } });
});

test('an import shows its changes before it makes them', async ({ page }) => {
  await page.goto('/settings/backup');
  await page.getByRole('button', { name: 'Import YAML' }).click();
  const dialog = page.getByRole('dialog', { name: 'Import YAML' });
  await dialog
    .getByLabel('YAML', { exact: true })
    .fill('version: 1\nservices:\n  - id: imported\n    name: Imported service\n');
  await dialog.getByRole('button', { name: 'Preview changes' }).click();
  await expect(dialog.getByText('Services: add 1, update 0, delete 0')).toBeVisible();
  const names = async () =>
    (await callApi<{ name: string }[]>(page.request, 'GET', '/services')).map(({ name }) => name);
  expect(await names()).not.toContain('Imported service');
  await dialog.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(dialog).toBeHidden();
  expect(await names()).toContain('Imported service');
});
