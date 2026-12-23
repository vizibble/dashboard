import { sql } from 'drizzle-orm';
import {
  check,
  doublePrecision,
  index,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

import { organization } from './organisation';
import { parameter } from './templates';

/**
 * One entry of the list behind a `uses_list` parameter (an operator, an item, a stop reason…).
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
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    unique('parameter_options_organization_id_id_unique').on(table.organizationId, table.id),
    uniqueIndex('parameter_options_name_unique').on(
      table.organizationId,
      table.parameterId,
      sql`lower(${table.name})`,
    ),
  ],
);

/** What choosing a list entry sets on another key: an item's ideal rate, its die… */
export const parameterOptionValue = pgTable(
  'parameter_option_values',
  {
    optionId: text('option_id')
      .notNull()
      .references(() => parameterOption.id, { onDelete: 'cascade' }),
    parameterId: text('parameter_id')
      .notNull()
      .references(() => parameter.id, { onDelete: 'cascade' }),
    valueText: text('value_text'),
    valueNumber: doublePrecision('value_number'),
  },
  (table) => [
    primaryKey({ columns: [table.optionId, table.parameterId] }),
    index('parameter_option_values_parameter_idx').on(table.parameterId),
    check(
      'parameter_option_values_one_value_check',
      sql`num_nonnulls(${table.valueText}, ${table.valueNumber}) = 1`,
    ),
  ],
);
