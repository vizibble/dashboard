import * as SQLite from 'expo-sqlite';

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

export function cacheRead<T>(scope: string, key: string): { data: T; updatedAt: string } | undefined {
  const row = db.getFirstSync<{ payload: string; updated_at: string }>(
    'SELECT payload, updated_at FROM mobile_cache WHERE scope = ? AND key = ?',
    [scope, key],
  );

  if (!row) {
    return undefined;
  }

  return { data: JSON.parse(row.payload) as T, updatedAt: row.updated_at };
}

export function cacheWrite(scope: string, key: string, data: unknown) {
  db.runSync('INSERT OR REPLACE INTO mobile_cache (scope, key, payload, updated_at) VALUES (?, ?, ?, ?)', [
    scope,
    key,
    JSON.stringify(data),
    new Date().toISOString(),
  ]);
}

export function clearMobileCache(scope?: string) {
  if (scope) {
    db.runSync('DELETE FROM mobile_cache WHERE scope = ?', [scope]);
  } else {
    db.runSync('DELETE FROM mobile_cache');
  }
}
