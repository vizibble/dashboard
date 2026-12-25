import { index, pgTable, text, timestamp } from 'drizzle-orm/pg-core';

import { user } from './auth';

/** A phone that gets its owner's alert notifications. */
export const pushToken = pgTable(
  'push_tokens',
  {
    token: text('token').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('push_tokens_user_id_idx').on(table.userId)],
);
