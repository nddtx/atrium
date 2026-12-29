import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { Bootstrap, Role } from '@atrium/shared';
import type { InjectOptions } from 'fastify';
import { createApp } from '../../src/app.ts';
import { succeeded } from '../../src/checks/types.ts';
import type { Overrides } from '../../src/context.ts';
import { readEnv } from '../../src/env.ts';

export const PASSWORD = 'correct horse battery';

export interface TestResponse<T = any> {
  status: number;
  body: T;
  headers: Record<string, unknown>;
  text: string;
}

type Method = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';

/** Keeps a cookie and CSRF token, like a browser tab would. */
export class Client {
  cookie = '';
  csrf = '';
  readonly #inject: (options: InjectOptions) => Promise<any>;

  constructor(inject: (options: InjectOptions) => Promise<any>) {
    this.#inject = inject;
  }

  async request<T = any>(
    method: Method,
    url: string,
    body?: unknown,
    headers: Record<string, string> = {},
  ): Promise<TestResponse<T>> {
    const response = await this.#inject({
      method,
      url: `/api${url}`,
      headers: {
        ...(this.cookie && { cookie: this.cookie }),
        ...(this.csrf && { 'x-csrf-token': this.csrf }),
        ...headers,
      },
      ...(body !== undefined && { payload: body as object }),
    });
    const cookie = response.cookies.find((entry: any) => entry.name === 'atrium_session');
    if (cookie) this.cookie = `atrium_session=${cookie.value}`;
    const isJson = String(response.headers['content-type']).includes('json');
    return {
      status: response.statusCode,
      body: isJson ? response.json() : response.body,
      headers: response.headers,
      text: response.body,
    };
  }

  get<T = any>(url: string) {
    return this.request<T>('GET', url);
  }

  /** For steps that must work: fails the test with the server's message if they do not. */
  async must<T = any>(method: Method, url: string, body?: unknown): Promise<T> {
    const response = await this.request<T>(method, url, body);
    if (response.status >= 300)
      throw new Error(`${method} ${url}: ${response.status} ${response.text}`);
    return response.body;
  }

  async bootstrap(): Promise<Bootstrap> {
    const { body } = await this.get<Bootstrap>('/bootstrap');
    this.csrf = body.csrfToken ?? '';
    return body;
  }

  async login(username: string, password = PASSWORD) {
    const response = await this.request('POST', '/auth/login', { username, password });
    await this.bootstrap();
    return response;
  }
}

/** Starts a complete server with its own data folder. Checks succeed unless a test replaces them. */
export async function startServer(
  options: { dataDir?: string; overrides?: Overrides; env?: Record<string, string> } = {},
) {
  const dataDir = options.dataDir ?? mkdtempSync(path.join(tmpdir(), 'atrium-test-'));
  const env = readEnv({
    ATRIUM_DATA_DIR: dataDir,
    ATRIUM_CONFIG_FILE: path.join(dataDir, 'config.yaml'),
    ATRIUM_LOG_LEVEL: 'silent',
    ...options.env,
  });
  const { app, context } = await createApp(env, {
    runCheck: async () => succeeded(12, 'HTTP 200'),
    sendNotification: async () => {},
    ...options.overrides,
  });
  await app.ready();
  const client = () => new Client((request) => app.inject(request) as Promise<any>);
  return {
    app,
    context,
    dataDir,
    client,
    async setup(): Promise<Client> {
      const admin = client();
      await admin.must('POST', '/auth/setup', { username: 'admin', password: PASSWORD });
      await admin.bootstrap();
      return admin;
    },
    async addUser(admin: Client, username: string, role: Role): Promise<Client> {
      await admin.must('POST', '/users', { username, role, password: PASSWORD });
      const user = client();
      await user.login(username);
      return user;
    },
    /** Stops the server but keeps its data. */
    stop: () => app.close(),
    async destroy() {
      await app.close();
      rmSync(dataDir, { recursive: true, force: true });
    },
  };
}

export type TestServer = Awaited<ReturnType<typeof startServer>>;
