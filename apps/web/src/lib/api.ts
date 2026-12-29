import type { ApiError } from '@atrium/shared';

/** An error answer of the server, with messages per form field if there are any. */
export class RequestError extends Error {
  override name = 'RequestError';
  readonly status: number;
  readonly fields: Record<string, string>;

  constructor(status: number, body: ApiError) {
    super(body.error);
    this.status = status;
    this.fields = body.fields ?? {};
  }
}

let csrfToken: string | null = null;

/** The token comes with the bootstrap data. The server checks it on every change. */
export function setCsrfToken(token: string | null): void {
  csrfToken = token;
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const isFile = body instanceof FormData;
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers: {
        ...(body !== undefined && !isFile && { 'content-type': 'application/json' }),
        ...(csrfToken && method !== 'GET' && { 'x-csrf-token': csrfToken }),
      },
      ...(body !== undefined && { body: isFile ? body : JSON.stringify(body) }),
    });
  } catch {
    throw new RequestError(0, { error: 'The server cannot be reached' });
  }
  const isJson = response.headers.get('content-type')?.includes('application/json');
  const data: unknown = isJson ? await response.json() : await response.text();
  if (response.ok) return data as T;
  const fallback = { error: `The server answered with status ${response.status}` };
  throw new RequestError(response.status, isJson ? (data as ApiError) : fallback);
}

export const api = {
  get: <T>(path: string) => request<T>('GET', path),
  post: <T = unknown>(path: string, body?: unknown) => request<T>('POST', path, body),
  patch: <T = unknown>(path: string, body: unknown) => request<T>('PATCH', path, body),
  put: <T = unknown>(path: string, body: unknown) => request<T>('PUT', path, body),
  delete: <T = unknown>(path: string) => request<T>('DELETE', path),
  upload<T = unknown>(path: string, file: File) {
    const form = new FormData();
    form.append('file', file);
    return request<T>('POST', path, form);
  },
};
