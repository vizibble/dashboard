import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';

import { databaseSchema } from '@/db/schema';

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error('DATABASE_URL is required');
}

const client = postgres(connectionString);

export const db = drizzle({ client, schema: databaseSchema });

/** Dashboard analytics reads: a pathological query is cancelled instead of holding a connection. */
const analyticsClient = postgres(connectionString, {
  max: 5,
  connection: { statement_timeout: 10_000 },
});

export const analyticsDb = drizzle({
  client: analyticsClient,
  schema: databaseSchema,
});
