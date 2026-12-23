import { sql } from 'drizzle-orm';
import { boolean, check, foreignKey, index, pgTable, text, uniqueIndex } from 'drizzle-orm/pg-core';

import { alertRule } from './alerts';
import { dashboardWidget } from './dashboards';
import { device } from './devices';
import { location } from './locations';
import { deviceTemplate } from './templates';

/**
 * The devices an alert rule or a dashboard widget reads from. Each row belongs to exactly one
 * owner and is exactly one device, one location (optionally with everything inside it) or one
 * template (every device on it). An owner with no rows reads its default (the whole organisation,
 * or the widget's dashboard).
 */
export const target = pgTable(
  'targets',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id').notNull(),
    alertRuleId: text('alert_rule_id'),
    widgetId: text('widget_id'),
    deviceId: text('device_id'),
    locationId: text('location_id'),
    templateId: text('template_id'),
    includeChildLocations: boolean('include_child_locations').default(true).notNull(),
  },
  (table) => [
    foreignKey({
      name: 'data_sources_alert_rule_same_organization_fk',
      columns: [table.organizationId, table.alertRuleId],
      foreignColumns: [alertRule.organizationId, alertRule.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'data_sources_widget_same_organization_fk',
      columns: [table.organizationId, table.widgetId],
      foreignColumns: [dashboardWidget.organizationId, dashboardWidget.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'data_sources_device_same_organization_fk',
      columns: [table.organizationId, table.deviceId],
      foreignColumns: [device.organizationId, device.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'data_sources_location_same_organization_fk',
      columns: [table.organizationId, table.locationId],
      foreignColumns: [location.organizationId, location.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'data_sources_template_same_organization_fk',
      columns: [table.organizationId, table.templateId],
      foreignColumns: [deviceTemplate.organizationId, deviceTemplate.id],
    }).onDelete('cascade'),
    check('targets_one_owner_check', sql`num_nonnulls(${table.alertRuleId}, ${table.widgetId}) = 1`),
    check(
      'data_sources_one_target_check',
      sql`num_nonnulls(${table.deviceId}, ${table.locationId}, ${table.templateId}) = 1`,
    ),
    uniqueIndex('data_sources_owner_target_unique').on(
      sql`coalesce(${table.alertRuleId}, ${table.widgetId})`,
      sql`coalesce(${table.deviceId}, ${table.locationId}, ${table.templateId})`,
    ),
    index('data_sources_alert_rule_idx').on(table.alertRuleId),
    index('data_sources_widget_idx').on(table.widgetId),
    index('data_sources_device_idx').on(table.deviceId),
    index('data_sources_location_idx').on(table.locationId),
    index('data_sources_template_idx').on(table.templateId),
  ],
);
