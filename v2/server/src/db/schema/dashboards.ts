import { timeRanges } from '@vizibble/shared/dashboards';
import { relations, sql } from 'drizzle-orm';
import {
  boolean,
  check,
  foreignKey,
  index,
  integer,
  numeric,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

import { user } from './auth';
import { device } from './devices';
import { location } from './locations';
import { oneOf } from './one-of';
import { organization } from './organisation';
import { deviceTemplate } from './templates';

/**
 * Saved dashboards. The dashboard-level time range is inherited by every widget
 * that does not override it. A custom range uses `time_from`/`time_to`; presets resolve
 * against the organisation timezone at query time.
 */
export const dashboard = pgTable(
  'dashboards',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    description: text('description'),
    scope: text('scope').notNull(),
    locationId: text('location_id'),
    deviceId: text('device_id'),
    templateId: text('template_id'),
    createdBy: text('created_by').references(() => user.id, {
      onDelete: 'set null',
    }),
    visibility: text('visibility').default('organisation').notNull(),
    isDefault: boolean('is_default').default(false).notNull(),
    timeRange: text('time_range').default('24h').notNull(),
    timeFrom: timestamp('time_from', { withTimezone: true }),
    timeTo: timestamp('time_to', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    unique('dashboards_organization_id_id_unique').on(table.organizationId, table.id),
    foreignKey({
      name: 'dashboards_location_same_organization_fk',
      columns: [table.organizationId, table.locationId],
      foreignColumns: [location.organizationId, location.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'dashboards_device_same_organization_fk',
      columns: [table.organizationId, table.deviceId],
      foreignColumns: [device.organizationId, device.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'dashboards_template_same_organization_fk',
      columns: [table.organizationId, table.templateId],
      foreignColumns: [deviceTemplate.organizationId, deviceTemplate.id],
    }).onDelete('cascade'),
    check(
      'dashboards_scope_check',
      sql`${table.scope} in ('organisation', 'location', 'device', 'template')`,
    ),
    check('dashboards_time_range_check', oneOf(table.timeRange, timeRanges)),
    check('dashboards_visibility_check', sql`${table.visibility} in ('private', 'organisation')`),
    check(
      'dashboards_scope_target_check',
      sql`(${table.scope} = 'organisation' and num_nonnulls(${table.locationId}, ${table.deviceId}, ${table.templateId}) = 0)
        or (${table.scope} = 'location' and ${table.locationId} is not null and num_nonnulls(${table.deviceId}, ${table.templateId}) = 0)
        or (${table.scope} = 'device' and ${table.deviceId} is not null and num_nonnulls(${table.locationId}, ${table.templateId}) = 0)
        or (${table.scope} = 'template' and ${table.templateId} is not null and num_nonnulls(${table.locationId}, ${table.deviceId}) = 0)`,
    ),
    check(
      'dashboards_custom_range_check',
      sql`(${table.timeRange} = 'custom') = (${table.timeFrom} is not null and ${table.timeTo} is not null)
        and (${table.timeFrom} is null or ${table.timeFrom} < ${table.timeTo})`,
    ),
    // At most one default dashboard per scope target.
    uniqueIndex('dashboards_default_unique')
      .on(
        table.organizationId,
        table.scope,
        sql`coalesce(${table.locationId}, ${table.deviceId}, ${table.templateId}, '')`,
      )
      .where(sql`${table.isDefault}`),
    index('dashboards_organization_scope_idx').on(table.organizationId, table.scope),
  ],
);

/**
 * One visualisation on a dashboard. Query, presentation and layout are independent
 * column groups, so changing `type` never touches the telemetry query.
 * `time_range` null = use the dashboard range.
 */
export const dashboardWidget = pgTable(
  'dashboard_widgets',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id').notNull(),
    dashboardId: text('dashboard_id').notNull(),
    title: text('title').notNull(),
    type: text('type').notNull(),

    // Query
    metricKey: text('metric_key').notNull(),
    aggregation: text('aggregation'),
    bucketSize: text('bucket_size').default('auto').notNull(),
    splitByDevice: boolean('split_by_device').default(true).notNull(),
    // Headline values compare with the previous period; only applies to a value widget with a calculation.
    comparePrevious: boolean('compare_previous').default(true).notNull(),
    timeRange: text('time_range'),
    timeFrom: timestamp('time_from', { withTimezone: true }),
    timeTo: timestamp('time_to', { withTimezone: true }),
    // Map widgets: a device is placed at its latest readings of these two metrics.
    latitudeMetric: text('latitude_metric'),
    longitudeMetric: text('longitude_metric'),

    // Presentation
    decimals: integer('decimals'),
    showUnit: boolean('show_unit').default(true).notNull(),
    showLegend: boolean('show_legend').default(true).notNull(),
    color: text('color'),
    minValue: numeric('min_value', { precision: 30, scale: 10 }),
    maxValue: numeric('max_value', { precision: 30, scale: 10 }),
    trueLabel: text('true_label'),
    falseLabel: text('false_label'),

    // Layout: position and size on a 12-column grid of fixed-height rows
    x: integer('x').default(0).notNull(),
    y: integer('y').default(0).notNull(),
    width: integer('width').default(4).notNull(),
    height: integer('height').default(2).notNull(),

    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    unique('dashboard_widgets_organization_id_id_unique').on(table.organizationId, table.id),
    foreignKey({
      name: 'dashboard_widgets_dashboard_same_organization_fk',
      columns: [table.organizationId, table.dashboardId],
      foreignColumns: [dashboard.organizationId, dashboard.id],
    }).onDelete('cascade'),
    check(
      'dashboard_widgets_type_check',
      sql`${table.type} in ('kpi', 'stat', 'line', 'area', 'bar', 'gauge', 'radial', 'thermometer', 'level', 'battery', 'linear', 'compass', 'donut', 'indicator', 'state', 'table', 'map', 'oee', 'activity', 'breakdown')`,
    ),
    check(
      'dashboard_widgets_aggregation_check',
      sql`${table.aggregation} in ('latest', 'raw', 'avg', 'min', 'max', 'sum', 'count', 'increase')`,
    ),
    check(
      'dashboard_widgets_bucket_size_check',
      sql`${table.bucketSize} in ('auto', '1m', '5m', '15m', '1h', '6h', '1d', '1w')`,
    ),
    check('dashboard_widgets_time_range_check', oneOf(table.timeRange, timeRanges)),
    check(
      'dashboard_widgets_min_max_check',
      sql`${table.minValue} is null or ${table.maxValue} is null or ${table.minValue} < ${table.maxValue}`,
    ),
    check(
      'dashboard_widgets_custom_range_check',
      sql`(${table.timeRange} is not distinct from 'custom') = (${table.timeFrom} is not null and ${table.timeTo} is not null)
        and (${table.timeFrom} is null or ${table.timeFrom} < ${table.timeTo})`,
    ),
    check(
      'dashboard_widgets_map_metrics_check',
      sql`(${table.type} = 'map') = (${table.latitudeMetric} is not null and ${table.longitudeMetric} is not null)`,
    ),
    check(
      'dashboard_widgets_layout_check',
      sql`${table.x} >= 0 and ${table.y} >= 0 and ${table.width} >= 1 and ${table.x} + ${table.width} <= 12
        and ${table.height} between 1 and 8`,
    ),
    check(
      'dashboard_widgets_decimals_check',
      sql`${table.decimals} is null or ${table.decimals} between 0 and 6`,
    ),
    index('dashboard_widgets_dashboard_position_idx').on(table.dashboardId, table.y, table.x),
  ],
);

/**
 * Public read-only link to one dashboard. At most one per dashboard: regenerating replaces
 * the token, so the old link stops working. Expired links are rejected, not deleted.
 */
export const dashboardShareLink = pgTable(
  'dashboard_share_links',
  {
    dashboardId: text('dashboard_id').primaryKey(),
    // Deleted with its dashboard, which is deleted with its organisation.
    organizationId: text('organization_id').notNull(),
    token: text('token').notNull(),
    createdBy: text('created_by').references(() => user.id, {
      onDelete: 'set null',
    }),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    foreignKey({
      name: 'dashboard_share_links_dashboard_same_organization_fk',
      columns: [table.organizationId, table.dashboardId],
      foreignColumns: [dashboard.organizationId, dashboard.id],
    }).onDelete('cascade'),
    uniqueIndex('dashboard_share_links_token_idx').on(table.token),
  ],
);

/** Value bands for gauges, KPIs and charts (e.g. ≥ 80 → amber). */
export const dashboardWidgetThreshold = pgTable(
  'dashboard_widget_thresholds',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id').notNull(),
    widgetId: text('widget_id').notNull(),
    value: numeric('value', { precision: 30, scale: 10 }).notNull(),
    color: text('color').notNull(),
    label: text('label'),
  },
  (table) => [
    foreignKey({
      name: 'dashboard_widget_thresholds_widget_same_organization_fk',
      columns: [table.organizationId, table.widgetId],
      foreignColumns: [dashboardWidget.organizationId, dashboardWidget.id],
    }).onDelete('cascade'),
    unique('dashboard_widget_thresholds_widget_value_unique').on(table.widgetId, table.value),
  ],
);

export const dashboardRelations = relations(dashboard, ({ many }) => ({
  widgets: many(dashboardWidget),
}));

export const dashboardWidgetRelations = relations(dashboardWidget, ({ one, many }) => ({
  dashboard: one(dashboard, {
    fields: [dashboardWidget.dashboardId],
    references: [dashboard.id],
  }),
  thresholds: many(dashboardWidgetThreshold),
}));

export const dashboardWidgetThresholdRelations = relations(dashboardWidgetThreshold, ({ one }) => ({
  widget: one(dashboardWidget, {
    fields: [dashboardWidgetThreshold.widgetId],
    references: [dashboardWidget.id],
  }),
}));
