import { relations, sql } from 'drizzle-orm';
import {
  boolean,
  check,
  doublePrecision,
  index,
  pgTable,
  primaryKey,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

import { device } from './devices';

/**
 * TimescaleDB hypertable on `timestamp` (see migrations 0016, 0062; TimescaleDB is required).
 * One reading per device,
 * metric and instant; the natural key doubles as the dominant query index.
 */
export const telemetry = pgTable(
  'telemetry',
  {
    deviceId: text('device_id')
      .notNull()
      .references(() => device.id, { onDelete: 'restrict' }),
    metricKey: text('metric_key').notNull(),
    timestamp: timestamp('timestamp', { withTimezone: true }).notNull(),
    // Sensor values: 8-byte floats sum far faster and compress far better than numeric.
    valueNumeric: doublePrecision('value_numeric'),
    valueText: text('value_text'),
    valueBoolean: boolean('value_boolean'),
  },
  (table) => [
    check(
      'telemetry_exactly_one_value_check',
      sql`num_nonnulls(${table.valueNumeric}, ${table.valueText}, ${table.valueBoolean}) = 1`,
    ),
    primaryKey({
      name: 'telemetry_pkey',
      columns: [table.deviceId, table.metricKey, table.timestamp],
    }),
    index('telemetry_timestamp_idx').on(table.timestamp),
  ],
);

export const telemetryRelations = relations(telemetry, ({ one }) => ({
  device: one(device, {
    fields: [telemetry.deviceId],
    references: [device.id],
  }),
}));
