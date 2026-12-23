import { relations, sql } from 'drizzle-orm';
import {
  boolean,
  check,
  doublePrecision,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

import { device } from './devices';
import { organization } from './organisation';

export const deviceTemplate = pgTable(
  'device_templates',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    description: text('description'),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    // Running rule: a device runs while this reading keeps changing ('changes', a counter) or is above a threshold.
    runMetricKey: text('run_metric_key'),
    runRule: text('run_rule', { enum: ['changes', 'above'] }),
    runThreshold: doublePrecision('run_threshold'),
    // No reading for this long means the device is off.
    offAfterMinutes: integer('off_after_minutes').default(3).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    unique('device_templates_organization_id_id_unique').on(table.organizationId, table.id),
    check('device_templates_run_rule_check', sql`${table.runRule} in ('changes', 'above')`),
    uniqueIndex('device_templates_organization_name_unique')
      .on(table.organizationId, table.name)
      .where(sql`${table.deletedAt} is null`),
    // Either no running rule, a counter that changes, or a reading above a threshold.
    check(
      'device_templates_run_rule_consistent_check',
      sql`(${table.runMetricKey} is null and ${table.runRule} is null and ${table.runThreshold} is null)
        or (${table.runRule} = 'changes' and ${table.runMetricKey} is not null and ${table.runThreshold} is null)
        or (${table.runRule} = 'above' and ${table.runMetricKey} is not null and ${table.runThreshold} is not null)`,
    ),
    check('device_templates_off_after_check', sql`${table.offAfterMinutes} between 1 and 1440`),
  ],
);

/**
 * The catalogue of everything a template can have: readings the device sends, and context
 * (operator, target…) that hold on a device until they change. Rows with a null organisation are
 * built-in and shared; others belong to one organisation. OEE reads the built-in context parameters
 * `target`, `ideal_rate`, `counts_per_unit` and `rejected` by key.
 */
export const parameter = pgTable(
  'parameters',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id').references(() => organization.id, { onDelete: 'cascade' }),
    key: text('key').notNull(),
    label: text('label').notNull(),
    // reading: sent by the device as telemetry. context: holds on a device until it changes (operator, target…), set by people or the device.
    kind: text('kind', { enum: ['reading', 'context', 'calculated'] }).notNull(),
    unit: text('unit'),
    symbol: text('symbol'),
    dataType: text('data_type', { enum: ['number', 'integer', 'string', 'boolean'] }).notNull(),
    formula: text('formula'),
    // A running total that only goes up (meter, counter), except when it resets.
    isCounter: boolean('is_counter').default(false).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    check('parameters_kind_check', sql`${table.kind} in ('reading', 'context', 'calculated')`),
    check('parameters_data_type_check', sql`${table.dataType} in ('number', 'integer', 'string', 'boolean')`),
    check(
      'parameters_counter_numeric_check',
      sql`not ${table.isCounter} or (${table.kind} = 'reading' and ${table.dataType} in ('number', 'integer'))`,
    ),
    check(
      'parameters_context_type_check',
      sql`${table.kind} <> 'context' or ${table.dataType} in ('number', 'string')`,
    ),
    check(
      'parameters_calculated_check',
      sql`(${table.kind} = 'calculated' and ${table.formula} is not null and ${table.dataType} in ('number', 'integer'))
        or (${table.kind} <> 'calculated' and ${table.formula} is null)`,
    ),
    uniqueIndex('parameters_builtin_key_unique')
      .on(table.key)
      .where(sql`${table.organizationId} is null`),
    uniqueIndex('parameters_organization_key_unique')
      .on(table.organizationId, table.key)
      .where(sql`${table.organizationId} is not null`),
  ],
);

/** The parameters of a template. Editing them applies to every device of the template at once. */
export const templateParameter = pgTable(
  'template_parameters',
  {
    id: text('id').primaryKey(),
    templateId: text('template_id')
      .notNull()
      .references(() => deviceTemplate.id, { onDelete: 'cascade' }),
    parameterId: text('parameter_id')
      .notNull()
      .references(() => parameter.id, { onDelete: 'restrict' }),
  },
  (table) => [
    unique('template_parameters_template_parameter_unique').on(table.templateId, table.parameterId),
    index('template_parameters_parameter_idx').on(table.parameterId),
  ],
);

export const deviceTemplateRelations = relations(deviceTemplate, ({ many }) => ({
  parameters: many(templateParameter),
  devices: many(device),
}));

export const templateParameterRelations = relations(templateParameter, ({ one }) => ({
  template: one(deviceTemplate, {
    fields: [templateParameter.templateId],
    references: [deviceTemplate.id],
  }),
  parameter: one(parameter, {
    fields: [templateParameter.parameterId],
    references: [parameter.id],
  }),
}));

export const parameterRelations = relations(parameter, ({ many }) => ({
  templates: many(templateParameter),
}));
