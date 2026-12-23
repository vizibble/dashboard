import { sql } from 'drizzle-orm';
import { boolean, check, foreignKey, index, pgTable, text, timestamp, unique } from 'drizzle-orm/pg-core';

import { user } from './auth';
import { device } from './devices';
import { organization } from './organisation';

/** Why a device stopped. */
export const stopReason = pgTable(
  'stop_reasons',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    planned: boolean('planned').default(false).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    unique('stop_reasons_organization_id_id_unique').on(table.organizationId, table.id),
    unique('stop_reasons_organization_id_name_unique').on(table.organizationId, table.name),
  ],
);

/** A stop on a device with its reason, one row per stop. */
export const deviceStop = pgTable(
  'device_stops',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id').notNull(),
    deviceId: text('device_id').notNull(),
    reasonId: text('reason_id').notNull(),
    startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
    endsAt: timestamp('ends_at', { withTimezone: true }).notNull(),
    note: text('note'),
    createdBy: text('created_by').references(() => user.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    // Overlap per device is blocked by the device_stops_device_no_overlap exclusion constraint (migration 0057).
    index('device_stops_organization_reason_idx').on(table.organizationId, table.reasonId),
    foreignKey({
      name: 'device_stops_device_same_organization_fk',
      columns: [table.organizationId, table.deviceId],
      foreignColumns: [device.organizationId, device.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'device_stops_reason_same_organization_fk',
      columns: [table.organizationId, table.reasonId],
      foreignColumns: [stopReason.organizationId, stopReason.id],
    }).onDelete('restrict'),
    index('device_stops_device_id_starts_at_idx').on(table.deviceId, table.startsAt),
    check('device_stops_ends_after_start_check', sql`${table.endsAt} > ${table.startsAt}`),
  ],
);
