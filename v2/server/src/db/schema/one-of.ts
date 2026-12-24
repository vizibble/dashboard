import { sql } from 'drizzle-orm';

/** `column in ('a', 'b')` for a fixed list from the shared constants; null values pass. */
export const oneOf = (column: unknown, values: readonly string[]) =>
  sql`${column} in (${sql.raw(values.map((value) => `'${value}'`).join(', '))})`;
