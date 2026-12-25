import type { z } from 'zod';

import { authClient } from '@/features/auth/client';

const apiBaseUrl = process.env.EXPO_PUBLIC_API_URL;

if (!apiBaseUrl) {
  throw new Error('EXPO_PUBLIC_API_URL is not configured.');
}

const TIMEOUT_MS = 20_000;

function apiUrl(path: string) {
  return new URL(`/api/v2${path}`, apiBaseUrl).toString();
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

/** Calls the API and validates the `data` it returns against a shared schema. */
export async function apiFetch<S extends z.ZodType>(
  path: string,
  schema: S,
  { signal, ...init }: RequestInit = {},
): Promise<z.output<S>> {
  const controller = new AbortController();

  const abort = () => controller.abort();

  signal?.addEventListener('abort', abort);
  const timer = setTimeout(abort, TIMEOUT_MS);

  try {
    const response = await fetch(apiUrl(path), {
      ...init,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Cookie: await authClient.getCookie(),
        ...init.headers,
      },
      signal: controller.signal,
    });

    if (response.status === 204) {
      return schema.parse(undefined);
    }

    // A proxy or crash can answer with HTML, so a body that isn't JSON is not an exception.
    const payload: unknown = await response.json().catch(() => null);

    if (response.status === 401) {
      // Refreshes the session, which sends an expired one back to the login screen.
      void authClient.getSession();
    }
    if (!response.ok) {
      const message = isRecord(payload) && typeof payload.error === 'string' ? payload.error : undefined;

      throw new ApiError(response.status, message ?? 'The request failed. Try again.');
    }

    const result = schema.safeParse(isRecord(payload) ? payload.data : undefined);

    if (!result.success) {
      throw new Error('The server returned an invalid response.');
    }

    return result.data;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}
