import { expect, test } from '@playwright/test';
import { SMTPServer } from 'smtp-server';
import { callApi, startReceiver } from './support.ts';

/** Receivers on this computer stand in for ntfy, Discord and a mail server. */
let receiver: Awaited<ReturnType<typeof startReceiver>>;
let mailServer: SMTPServer;
let mailPort = 0;
const mails: string[] = [];

test.beforeAll(async () => {
  receiver = await startReceiver();
  mailServer = new SMTPServer({
    authOptional: true,
    disabledCommands: ['STARTTLS'],
    onData(stream, _session, done) {
      let mail = '';
      stream.on('data', (chunk) => {
        mail += chunk;
      });
      stream.on('end', () => {
        mails.push(mail);
        done();
      });
    },
  });
  await new Promise<void>((resolve) => {
    const { server } = mailServer;
    mailServer.listen(0, '127.0.0.1', () => {
      const address = server.address();
      mailPort = address && typeof address === 'object' ? address.port : 0;
      resolve();
    });
  });
});

test.afterAll(async () => {
  await receiver.stop();
  await new Promise<void>((resolve) => mailServer.close(() => resolve()));
});

test('an admin adds channels and sends test messages', async ({ page }) => {
  await page.goto('/settings/notifications');
  const sendTestAndSave = async () => {
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Send test' }).click();
    await expect(dialog.getByText('Test message sent')).toBeVisible();
    await dialog.getByRole('button', { name: 'Add channel' }).click();
    await expect(dialog).toBeHidden();
  };

  await page.getByRole('button', { name: 'ntfy' }).click();
  await page.getByLabel('Server').fill(receiver.url);
  await page.getByLabel('Topic').fill('homelab');
  await page.getByLabel('Access token').fill('tk_test');
  await sendTestAndSave();
  expect(JSON.parse(receiver.received.at(-1)?.body ?? '')).toMatchObject({ topic: 'homelab' });

  await page.getByRole('button', { name: 'Discord' }).click();
  await page.getByLabel('Webhook address').fill(`${receiver.url}/discord`);
  await sendTestAndSave();
  expect(receiver.received.at(-1)).toMatchObject({ path: '/discord' });
  expect(receiver.received.at(-1)?.body).toContain('Test from Test Home');

  await page.getByRole('button', { name: 'Email' }).click();
  await page.getByLabel('Mail server').fill('127.0.0.1');
  await page.getByLabel('Port').fill(String(mailPort));
  await page.getByLabel('Encryption').selectOption('none');
  await page.getByLabel('From').fill('atrium@example.com');
  await page.getByLabel('To', { exact: false }).last().fill('ada@example.com');
  await sendTestAndSave();
  expect(mails.at(-1)).toContain('Subject: Test from Test Home');

  // Stored secrets stay on the server.
  await page.getByRole('button', { name: 'Edit ntfy' }).click();
  await expect(page.getByLabel('Access token')).toHaveValue('Saved and encrypted');
  const channels = await (await page.request.get('/api/channels')).text();
  expect(channels).not.toContain('tk_test');
});

test('an outage and the recovery reach the channel of a rule', async ({ page }) => {
  const target = await startReceiver();
  const { id } = await callApi(page.request, 'POST', '/services', {
    name: 'Mail archive',
    url: target.url,
    check: { type: 'http', interval: 3600, retries: 0 },
  });
  await callApi(page.request, 'POST', '/channels', {
    name: 'Pager',
    type: 'webhook',
    config: { url: `${receiver.url}/pager` },
  });

  await page.goto('/settings/alerts');
  await page.getByRole('button', { name: 'New rule' }).click();
  await page.getByLabel('Name').fill('Archive is down');
  await page.getByText('Chosen services').click();
  await page.getByLabel('Mail archive').check();
  await page.getByLabel('Pager').check();
  await page.getByLabel('Alert after').fill('2');
  await page.getByRole('button', { name: 'Add rule' }).click();
  await expect(page.getByText('Mail archive: after 2 failed checks in a row')).toBeVisible();

  const pages = () =>
    receiver.received
      .filter(({ path }) => path === '/pager')
      .map(({ body }) => JSON.parse(body).event);
  const check = () => callApi(page.request, 'POST', `/services/${id}/check`);

  await check();
  target.answerWith(503);
  await check();
  expect(pages()).toEqual([]);
  await check();
  await expect.poll(pages).toEqual(['down']);
  await check();
  target.answerWith(200);
  await check();
  await expect.poll(pages).toEqual(['down', 'recovery']);

  await page.goto('/settings/notifications');
  await expect(page.getByText('Mail archive is down')).toBeVisible();
  await target.stop();
});
