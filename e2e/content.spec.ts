import { expect, test } from '@playwright/test';
import { callApi, startReceiver } from './support.ts';

test('an admin adds a service with a check and sees its status live', async ({ page }) => {
  const target = await startReceiver();
  await page.goto('/p/home');
  await page.getByRole('button', { name: 'Edit page' }).click();
  await page.getByRole('button', { name: 'Add card' }).click();
  await page.getByRole('button', { name: /^Service status/ }).click();

  // The service does not exist yet, so it is created from the card dialog.
  await page.getByRole('button', { name: 'New', exact: true }).click();
  const form = page.getByRole('dialog', { name: 'New service' });
  await expect(form.getByLabel('Name')).toBeFocused();
  await form.getByLabel('Name').fill('Photo library');
  await form.getByLabel('Group').fill('Media');
  await form.getByLabel('Address', { exact: true }).fill(target.url);
  await form.getByLabel('Interval (seconds)').fill('10');
  await form.getByRole('button', { name: 'Test check' }).click();
  await expect(form.getByText('The check succeeded')).toBeVisible();
  await form.getByRole('button', { name: 'Add service' }).click();
  await expect(form).toBeHidden();

  await page.getByRole('dialog').getByRole('button', { name: 'Add card' }).click();
  await page.getByRole('button', { name: 'Done' }).click();
  const card = page.locator('[data-card="service"]').filter({ hasText: 'Photo library' });
  // Exact, because the card also contains the word "uptime".
  await expect(card.getByText('Up', { exact: true })).toBeVisible({ timeout: 10_000 });

  // The next check fails. The page hears about it without a reload.
  target.answerWith(500);
  await card.getByRole('button', { name: 'Details of Photo library' }).click();
  const details = page.getByRole('dialog', { name: 'Photo library' });
  await details.getByRole('button', { name: 'Check now' }).click();
  await expect(details.getByText('Last check failed')).toBeVisible({ timeout: 10_000 });
  await page.keyboard.press('Escape');
  await expect(card.getByText('Down', { exact: true })).toBeVisible();
  await target.stop();
});

test('pages load without errors in the console', async ({ page }) => {
  const problems: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(message.text());
  });
  page.on('pageerror', (error) => problems.push(error.message));
  await page.goto('/p/home');
  await expect(page.getByText('Welcome to your new homepage.')).toBeVisible();
  await page.goto('/settings/appearance');
  await expect(page.getByLabel('Accent color')).toBeVisible();
  expect(problems).toEqual([]);
});

test('the server explains what is wrong with a form', async ({ page }) => {
  await page.goto('/settings/services');
  await page.getByRole('button', { name: 'New service' }).click();
  const form = page.getByRole('dialog', { name: 'New service' });
  await form.getByLabel('Address', { exact: true }).fill('not an address');
  await form.getByRole('button', { name: 'Add service' }).click();
  await expect(form.getByText('Enter a name', { exact: true })).toBeVisible();
  await expect(form.getByLabel('Name')).toHaveAttribute('aria-invalid', 'true');
  await expect(form.getByText(/Enter a full address/).first()).toBeVisible();
});

test('cards can be dragged, moved with the keyboard, and stay where they are', async ({ page }) => {
  const { id } = await callApi(page.request, 'POST', '/pages', { name: 'Layout' });
  for (const [index, title] of ['First', 'Second'].entries()) {
    const placement = { x: index * 4, y: 0, w: 4, h: 3 };
    const config = { text: title };
    await callApi(page.request, 'POST', `/pages/${id}/widgets`, {
      type: 'note',
      title,
      config,
      placement,
    });
  }
  await page.goto(`/p/${id}`);
  const first = page.getByRole('region', { name: 'First' });
  const second = page.getByRole('region', { name: 'Second' });
  await expect(first).toBeVisible();
  const start = await first.boundingBox();
  if (!start) throw new Error('The card has no position');

  await page.getByRole('button', { name: 'Edit page' }).click();
  const saved = page.waitForResponse((response) => response.url().endsWith('/layout'));
  await page.mouse.move(start.x + 40, start.y + start.height - 40);
  await page.mouse.down();
  await page.mouse.move(start.x + 500, start.y + start.height - 30, { steps: 8 });
  await page.mouse.move(start.x + 860, start.y + start.height - 40, { steps: 8 });
  await page.mouse.up();
  expect((await saved).ok()).toBe(true);
  await expect.poll(async () => (await first.boundingBox())?.x).toBeGreaterThan(start.x + 700);

  // One step to the left with the keyboard.
  const moved = page.waitForResponse((response) => response.url().endsWith('/layout'));
  await page.getByRole('button', { name: 'Move Second' }).focus();
  await page.keyboard.press('ArrowLeft');
  await moved;
  const places = await callApi<{ widgets: { title: string; x: number }[] }>(
    page.request,
    'GET',
    `/pages/${id}`,
  );
  expect(places.widgets.find(({ title }) => title === 'Second')?.x).toBe(3);

  const position = await first.boundingBox();
  await page.reload();
  await expect(second).toBeVisible();
  expect((await first.boundingBox())?.x).toBeCloseTo(position?.x ?? 0, 0);
});

test('cards stack on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/p/home');
  await expect(page.getByText('Welcome to your new homepage.')).toBeVisible();
  const cards = await page.locator('.card').evaluateAll((elements) =>
    elements.map((element) => {
      const { left, width } = element.getBoundingClientRect();
      return { left, width };
    }),
  );
  expect(new Set(cards.map(({ left }) => left)).size).toBe(1);
  expect(cards.every(({ width }) => width > 340)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

test('quick search finds bookmarks and opens pages', async ({ page }) => {
  await callApi(page.request, 'POST', '/bookmark-groups', {
    name: 'Reading',
    links: [{ name: 'Handbook', url: 'https://example.com/handbook' }],
  });
  await callApi(page.request, 'POST', '/pages', { name: 'Garage' });
  await page.goto('/p/home');
  await expect(page.getByText('Welcome to your new homepage.')).toBeVisible();
  await page.keyboard.press('Control+k');
  await expect(page.getByRole('combobox', { name: /Search pages/ })).toBeFocused();
  await page.keyboard.type('hand');
  await expect(page.getByRole('option', { name: /Handbook/ })).toBeVisible();
  await page.getByRole('combobox', { name: /Search pages/ }).fill('garage');
  await expect(page.getByRole('dialog').getByRole('option')).toHaveCount(1);
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/p\/garage$/);
});
