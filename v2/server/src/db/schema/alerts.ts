import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  foreignKey,
  index,
  numeric,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
} from 'drizzle-orm/pg-core';

import { user } from './auth';
import { device } from './devices';
import { organization } from './organisation';

/**
 * A rule that watches devices: a parameter crossing a limit. It is checked on every new
 * reading (instant) or once per finished hour, day or week, comparing the newest reading or a
 * summary of that period.
 */
export const alertRule = pgTable(
  'alert_rules',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    enabled: boolean('enabled').default(true).notNull(),
    metricKey: text('metric_key').notNull(),
    operator: text('operator').notNull(),
    threshold: numeric('threshold', { precision: 30, scale: 10 }).notNull(),
    frequency: text('frequency').default('instant').notNull(),
    calculation: text('calculation').default('latest').notNull(),
    /** End of the last finished hour, day or week that was checked; null until the first check. */
    lastPeriodEnd: timestamp('last_period_end', { withTimezone: true }),
    createdBy: text('created_by').references(() => user.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    unique('alert_rules_organization_id_id_unique').on(table.organizationId, table.id),
    check('alert_rules_frequency_check', sql`${table.frequency} in ('instant', 'hourly', 'daily', 'weekly')`),
    check(
      'alert_rules_calculation_check',
      sql`${table.calculation} in ('latest', 'avg', 'min', 'max', 'sum')`,
    ),
    // Instant alerts read the newest value; the others summarise a period.
    check(
      'alert_rules_calculation_matches_frequency_check',
      sql`(${table.frequency} = 'instant') = (${table.calculation} = 'latest')`,
    ),
    check(
      'alert_rules_operator_check',
      sql`${table.operator} in ('above', 'at_or_above', 'below', 'at_or_below')`,
    ),
    index('alert_rules_organization_enabled_idx').on(table.organizationId, table.enabled),
  ],
);

export const alertRuleRecipient = pgTable(
  'alert_rule_recipients',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id').notNull(),
    ruleId: text('rule_id').notNull(),
    email: text('email').notNull(),
  },
  (table) => [
    foreignKey({
      name: 'alert_rule_recipients_rule_same_organization_fk',
      columns: [table.organizationId, table.ruleId],
      foreignColumns: [alertRule.organizationId, alertRule.id],
    }).onDelete('cascade'),
    unique('alert_rule_recipients_rule_email_unique').on(table.ruleId, table.email),
  ],
);

/**
 * Whether each device currently meets a rule's condition. Notifications fire only when this
 * changes, and the change is written with its event in one transaction, so a device is never
 * announced twice and never silently skipped.
 */
export const alertState = pgTable(
  'alert_states',
  {
    organizationId: text('organization_id').notNull(),
    ruleId: text('rule_id').notNull(),
    deviceId: text('device_id').notNull(),
    status: text('status').notNull(),
    value: numeric('value', { precision: 30, scale: 10 }),
    changedAt: timestamp('changed_at', { withTimezone: true }).defaultNow().notNull(),
    checkedAt: timestamp('checked_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.ruleId, table.deviceId] }),
    foreignKey({
      name: 'alert_states_rule_same_organization_fk',
      columns: [table.organizationId, table.ruleId],
      foreignColumns: [alertRule.organizationId, alertRule.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'alert_states_device_same_organization_fk',
      columns: [table.organizationId, table.deviceId],
      foreignColumns: [device.organizationId, device.id],
    }).onDelete('cascade'),
    check('alert_states_status_check', sql`${table.status} in ('ok', 'firing')`),
    // Device-side lookup for the cascade; the primary key only serves the rule side.
    index('alert_states_device_id_idx').on(table.deviceId),
  ],
);

/**
 * The history: every time a device started or stopped meeting a rule. The device name and
 * threshold are copied in, so history still reads correctly after either changes.
 */
export const alertEvent = pgTable(
  'alert_events',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id').notNull(),
    ruleId: text('rule_id').notNull(),
    deviceId: text('device_id').references(() => device.id, { onDelete: 'set null' }),
    deviceName: text('device_name').notNull(),
    kind: text('kind').notNull(),
    value: numeric('value', { precision: 30, scale: 10 }),
    threshold: numeric('threshold', { precision: 30, scale: 10 }),
    periodFrom: timestamp('period_from', { withTimezone: true }),
    periodTo: timestamp('period_to', { withTimezone: true }),
    occurredAt: timestamp('occurred_at', { withTimezone: true }).defaultNow().notNull(),
    notifiedAt: timestamp('notified_at', { withTimezone: true }),
  },
  (table) => [
    foreignKey({
      name: 'alert_events_rule_same_organization_fk',
      columns: [table.organizationId, table.ruleId],
      foreignColumns: [alertRule.organizationId, alertRule.id],
    }).onDelete('cascade'),
    check('alert_events_kind_check', sql`${table.kind} in ('triggered', 'resolved')`),
    check(
      'alert_events_period_order_check',
      sql`${table.periodFrom} is null or ${table.periodTo} is null or ${table.periodFrom} < ${table.periodTo}`,
    ),
    index('alert_events_rule_occurred_idx').on(table.ruleId, table.occurredAt),
    index('alert_events_device_id_idx').on(table.deviceId),
    index('alert_events_pending_idx')
      .on(table.ruleId)
      .where(sql`${table.notifiedAt} is null`),
  ],
);
