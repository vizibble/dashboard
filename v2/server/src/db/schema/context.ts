import { sql } from 'drizzle-orm';
import {
  check,
  doublePrecision,
  foreignKey,
  index,
  pgTable,
  text,
  timestamp,
  unique,
} from 'drizzle-orm/pg-core';

import { user } from './auth';
import { device } from './devices';
import { parameter } from './templates';

/**
 * One change of one context value (a parameter of kind 'context') on a device. The value holds until the next change of the same
 * key; both values null clears it. A future `at` is a planned change.
 */
export const deviceContext = pgTable(
  'device_context',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id').notNull(),
    deviceId: text('device_id').notNull(),
    parameterId: text('parameter_id')
      .notNull()
      .references(() => parameter.id, { onDelete: 'cascade' }),
    at: timestamp('at', { withTimezone: true }).notNull(),
    valueText: text('value_text'),
    valueNumber: doublePrecision('value_number'),
    source: text('source', { enum: ['device', 'user'] }).notNull(),
    setBy: text('set_by').references(() => user.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    foreignKey({
      name: 'device_context_device_same_organization_fk',
      columns: [table.organizationId, table.deviceId],
      foreignColumns: [device.organizationId, device.id],
    }).onDelete('cascade'),
    unique('device_context_device_parameter_at_unique').on(table.deviceId, table.parameterId, table.at),
    index('device_context_device_at_idx').on(table.deviceId, table.at),
    index('device_context_parameter_idx').on(table.parameterId),
    check('device_context_source_check', sql`${table.source} in ('device', 'user')`),
    check('device_context_one_value_check', sql`${table.valueText} is null or ${table.valueNumber} is null`),
  ],
);
