import { sql } from 'drizzle-orm';
import { check, doublePrecision, pgTable, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';

import { organization } from './organisation';
import { parameter } from './templates';

/**
 * One entry of a pick list for a text job detail (an operator, an item…). Items can carry the
 * ideal rate and counts per unit, which are filled in when the item is chosen.
 */
export const parameterOption = pgTable(
  'parameter_options',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    parameterId: text('parameter_id')
      .notNull()
      .references(() => parameter.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    idealRate: doublePrecision('ideal_rate'),
    countsPerUnit: doublePrecision('counts_per_unit'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('parameter_options_name_unique').on(
      table.organizationId,
      table.parameterId,
      sql`lower(${table.name})`,
    ),
    check('parameter_options_rates_check', sql`${table.idealRate} > 0 and ${table.countsPerUnit} > 0`),
  ],
);
