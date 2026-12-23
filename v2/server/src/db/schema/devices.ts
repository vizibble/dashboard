import { relations, sql } from 'drizzle-orm';
import {
  boolean,
  check,
  doublePrecision,
  foreignKey,
  index,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

import { location } from './locations';
import { organization } from './organisation';
import { telemetry } from './telemetry';
import { deviceTemplate } from './templates';

/**
 * What the organisation monitors: a machine, vehicle, room, tank, meter… Shown to people as a
 * "device". It owns its key: the hardware fitted to it sends readings with that key, and every
 * reading is saved here under the metric name the hardware sends. Readings, dashboards, alerts and
 * reports are about it.
 */
export const device = pgTable(
  'devices',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    // References enforced in-org by the composite foreign keys below.
    templateId: text('template_id').notNull(),
    // Cleared when the device is deleted, so deleted devices never pin a location.
    locationId: text('location_id'),
    // Last reading stored for this device: the only connectivity evidence. Values are never used for it.
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true }),
    // sha256 of the secret the hardware sends in x-device-key.
    deviceKey: text('device_key').notNull().unique(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    check(
      'devices_active_has_location_check',
      sql`${table.deletedAt} is not null or ${table.locationId} is not null`,
    ),
    foreignKey({
      name: 'devices_location_same_organization_fk',
      columns: [table.organizationId, table.locationId],
      foreignColumns: [location.organizationId, location.id],
    }).onDelete('restrict'),
    unique('devices_organization_id_id_unique').on(table.organizationId, table.id),
    foreignKey({
      name: 'devices_template_same_organization_fk',
      columns: [table.organizationId, table.templateId],
      foreignColumns: [deviceTemplate.organizationId, deviceTemplate.id],
    }).onDelete('restrict'),
    uniqueIndex('devices_location_name_unique')
      .on(table.organizationId, table.locationId, sql`lower(${table.name})`)
      .where(sql`${table.deletedAt} is null`),
    index('devices_template_id_idx').on(table.templateId),
    index('devices_location_id_idx').on(table.locationId),
  ],
);

/** Last value of each input the hardware sent, so the page shows what arrives and what is ignored. */
export const deviceInput = pgTable(
  'device_inputs',
  {
    organizationId: text('organization_id').notNull(),
    deviceId: text('device_id').notNull(),
    name: text('name').notNull(),
    valueNumeric: doublePrecision('value_numeric'),
    valueText: text('value_text'),
    valueBoolean: boolean('value_boolean'),
    at: timestamp('at', { withTimezone: true }).notNull(),
    // Why the reading was not saved; null when it was.
    problem: text('problem'),
  },
  (table) => [
    primaryKey({ columns: [table.deviceId, table.name] }),
    foreignKey({
      name: 'device_inputs_device_same_organization_fk',
      columns: [table.organizationId, table.deviceId],
      foreignColumns: [device.organizationId, device.id],
    }).onDelete('cascade'),
    check(
      'device_inputs_one_value_check',
      sql`num_nonnulls(${table.valueNumeric}, ${table.valueText}, ${table.valueBoolean}) = 1`,
    ),
  ],
);

export const deviceRelations = relations(device, ({ one, many }) => ({
  location: one(location, {
    fields: [device.locationId],
    references: [location.id],
  }),
  template: one(deviceTemplate, {
    fields: [device.templateId],
    references: [deviceTemplate.id],
  }),
  telemetry: many(telemetry),
}));
