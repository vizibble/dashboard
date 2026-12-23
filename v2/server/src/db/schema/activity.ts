import { sql } from 'drizzle-orm';
import { check, foreignKey, index, pgTable, text, timestamp } from 'drizzle-orm/pg-core';

import { user } from './auth';
import { device } from './devices';

/** A stop on a device, one row per stop. Its reason and other details are its `entry_values`. */
export const deviceStop = pgTable(
  'device_stops',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id').notNull(),
    deviceId: text('device_id').notNull(),
    startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
    endsAt: timestamp('ends_at', { withTimezone: true }).notNull(),
    note: text('note'),
    createdBy: text('created_by').references(() => user.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    // Overlap per device is blocked by the device_stops_device_no_overlap exclusion constraint (migration 0057).
    foreignKey({
      name: 'device_stops_device_same_organization_fk',
      columns: [table.organizationId, table.deviceId],
      foreignColumns: [device.organizationId, device.id],
    }).onDelete('cascade'),
    index('device_stops_device_id_starts_at_idx').on(table.deviceId, table.startsAt),
    check('device_stops_ends_after_start_check', sql`${table.endsAt} > ${table.startsAt}`),
  ],
);
