import * as SQLite from 'expo-sqlite';
import { useSyncExternalStore } from 'react';
import type { z } from 'zod';

import { ApiError } from './api';

const db = SQLite.openDatabaseSync('vizibble-mobile.db');

db.execSync(`
  CREATE TABLE IF NOT EXISTS mobile_cache (
    scope TEXT NOT NULL,
    key TEXT NOT NULL,
    payload TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (scope, key)
  );
`);

function cacheRead<T>(scope: string, key: string): { data: T; updatedAt: string } | undefined {
  const row = db.getFirstSync<{ payload: string; updated_at: string }>(
    'SELECT payload, updated_at FROM mobile_cache WHERE scope = ? AND key = ?',
    [scope, key],
  );

  if (!row) {
    return undefined;
  }

  return { data: JSON.parse(row.payload) as T, updatedAt: row.updated_at };
}

function cacheWrite(scope: string, key: string, data: unknown) {
  db.runSync('INSERT OR REPLACE INTO mobile_cache (scope, key, payload, updated_at) VALUES (?, ?, ?, ?)', [
    scope,
    key,
    JSON.stringify(data),
    new Date().toISOString(),
  ]);
}

/** Screens showing a saved copy right now, and when each copy was saved. */
const stale = new Map<string, string>();

const listeners = new Set<() => void>();

function setStale(id: string, updatedAt: string | undefined) {
  if (updatedAt) {
    stale.set(id, updatedAt);
  } else {
    stale.delete(id);
  }
  listeners.forEach((listener) => listener());
}

/** When the oldest saved copy on show was saved, or undefined while everything is live. */
export function useStaleSince() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);

      return () => listeners.delete(listener);
    },
    () => [...stale.values()].sort()[0],
    // Server rendering (web build) has no saved copies.
    () => undefined,
  );
}

/** Runs the request, saves the answer, and falls back to the last saved one if it fails. */
export async function withCache<S extends z.ZodType>(
  scope: string,
  key: string,
  schema: S,
  request: () => Promise<z.output<S>>,
): Promise<z.output<S>> {
  try {
    const data = await request();

    cacheWrite(scope, key, data);
    setStale(`${scope}/${key}`, undefined);

    return data;
  } catch (error) {
    // A refusal (no access, deleted) must not be papered over with an old copy.
    const refused = error instanceof ApiError && error.status < 500;

    const cached = refused ? undefined : cacheRead<unknown>(scope, key);

    const result = schema.safeParse(cached?.data);

    if (cached && result.success) {
      setStale(`${scope}/${key}`, cached.updatedAt);

      return result.data;
    }
    throw error;
  }
}

export function clearMobileCache(scope?: string) {
  stale.clear();
  if (scope) {
    db.runSync('DELETE FROM mobile_cache WHERE scope = ?', [scope]);
  } else {
    db.runSync('DELETE FROM mobile_cache');
  }
}
