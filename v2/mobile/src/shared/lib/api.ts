import { authClient } from '@/features/auth/client';

const apiBaseUrl = process.env.EXPO_PUBLIC_API_URL;

if (!apiBaseUrl) {
  throw new Error('EXPO_PUBLIC_API_URL is not configured.');
}

function apiUrl(path: string) {
  return new URL(`/api/v2${path}`, apiBaseUrl).toString();
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export async function apiFetch<T>(
  path: string,
  init: RequestInit = {},
  parse: (payload: unknown) => T,
  signal?: AbortSignal,
) {
  const response = await fetch(apiUrl(path), {
    ...init,
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      Cookie: await authClient.getCookie(),
      ...init.headers,
    },
    signal,
  });

  const payload: unknown = await response.json();

  if (!response.ok) {
    const message = isRecord(payload) && typeof payload.error === 'string' ? payload.error : undefined;

    throw new Error(message ?? 'The request failed. Try again.');
  }
  if (!isRecord(payload) || !('data' in payload)) {
    throw new Error('The server returned an invalid response.');
  }

  return parse(payload.data);
}
