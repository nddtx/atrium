/** Shared by the browser tests, the Playwright config and the test server. */
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import type { APIRequestContext, Page } from '@playwright/test';

export const PORT = 3123;
export const BASE_URL = `http://127.0.0.1:${PORT}`;

/** Deleted at the start of every run. */
export const DATA_DIR = path.join(import.meta.dirname, '.data');
export const CONFIG_FILE = path.join(DATA_DIR, 'config.yaml');
export const ADMIN_STATE = path.join(DATA_DIR, 'admin-session.json');

/** Only used by the test server. */
export const ADMIN = { username: 'admin', password: 'e2e-test-password' };

export interface Received {
  path: string;
  body: string;
}

/** A small web server that remembers its requests: a service to watch, or a receiver of alerts. */
export async function startReceiver() {
  const received: Received[] = [];
  let status = 200;
  const server = createServer(async (request, response) => {
    let body = '';
    for await (const chunk of request) body += chunk;
    received.push({ path: request.url ?? '', body });
    response.writeHead(status, { 'content-type': 'application/json' }).end('{"ok":true}');
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    received,
    /** Changes the answer, to simulate an outage. */
    answerWith(next: number) {
      status = next;
    },
    stop: () => new Promise((resolve) => server.close(resolve)),
  };
}

/** Calls the API as the signed-in user of a browser page. */
export async function callApi<T = { id: string }>(
  request: APIRequestContext,
  method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE',
  url: string,
  data?: object,
): Promise<T> {
  const { csrfToken } = await (await request.get('/api/bootstrap')).json();
  const response = await request.fetch(`/api${url}`, {
    method,
    headers: { 'x-csrf-token': csrfToken ?? '' },
    ...(data && { data }),
  });
  if (!response.ok()) throw new Error(`${method} ${url}: ${await response.text()}`);
  return response.json();
}

export async function signIn(page: Page, username: string, password: string): Promise<void> {
  await page.goto('/login');
  await page.getByLabel('Username').fill(username);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
}
