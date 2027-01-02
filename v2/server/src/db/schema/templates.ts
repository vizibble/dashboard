import { recordedOn } from '@vizibble/shared/context';
import { relations, sql } from 'drizzle-orm';
import {
  type AnyPgColumn,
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
import { oneOf } from './one-of';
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
    // Running rule: a device runs while this reading keeps changing ('changes', a counter)
    // or is above a threshold.
    runMetricKey: text('run_metric_key'),
    runRule: text('run_rule', { enum: ['changes', 'above'] }),
    runThreshold: doublePrecision('run_threshold'),
    // No reading for this long means the device is off.
    offAfterMinutes: integer('off_after_minutes').default(3).notNull(),
    // Not working for less than this is a normal pause and still counts as running.
    idleAfterMinutes: integer('idle_after_minutes').default(1).notNull(),
    /** What the device makes: a parameter that adds up. OEE and output are counted in it. */
    outputMetricKey: text('output_metric_key'),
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
    check('device_templates_idle_after_check', sql`${table.idleAfterMinutes} between 1 and 1440`),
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
    // reading: sent by the device as telemetry. counter: a reading that is a running total and only
    // goes up, except when it resets. context: holds on a device until it changes (operator,
    // target…), set by people or the device.
    kind: text('kind', { enum: ['reading', 'counter', 'context', 'calculated'] }).notNull(),
    unit: text('unit'),
    symbol: text('symbol'),
    dataType: text('data_type', { enum: ['number', 'integer', 'string', 'boolean'] }).notNull(),
    formula: text('formula'),
    /** Each value is an amount since the last one (turns, kg), so a period is their sum. */
    addsUp: boolean('adds_up').default(false).notNull(),
    /** Held on the device until it changes, or filled in once on each stop or reject entry. */
    recordedOn: text('recorded_on', { enum: recordedOn }).default('device').notNull(),
    /** Picked from the organisation's `parameter_options` instead of typed. */
    usesList: boolean('uses_list').default(false).notNull(),
    /** A new value ends the running job and starts the next. */
    startsJob: boolean('starts_job').default(false).notNull(),
    /** The list parameter whose chosen entry sets this one; may itself be filled, so they chain. */
    filledById: text('filled_by_id').references((): AnyPgColumn => parameter.id, { onDelete: 'set null' }),
    /** Stays on the device when a job ends, like the speed of its counter. */
    outlastsJob: boolean('outlasts_job').default(false).notNull(),
    /** Lower comes first wherever details are listed. */
    position: integer('position').default(100).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    check('parameters_kind_check', sql`${table.kind} in ('reading', 'counter', 'context', 'calculated')`),
    check('parameters_data_type_check', sql`${table.dataType} in ('number', 'integer', 'string', 'boolean')`),
    check(
      'parameters_counter_numeric_check',
      sql`${table.kind} <> 'counter' or ${table.dataType} in ('number', 'integer')`,
    ),
    check(
      'parameters_adds_up_check',
      sql`not ${table.addsUp} or (${table.kind} in ('reading', 'calculated') and ${table.dataType} in ('number', 'integer'))`,
    ),
    check(
      'parameters_context_type_check',
      sql`${table.kind} <> 'context' or ${table.dataType} in ('number', 'string')`,
    ),
    check(
      'parameters_uses_list_check',
      sql`not ${table.usesList} or (${table.kind} = 'context' and ${table.dataType} = 'string')`,
    ),
    check(
      'parameters_job_rules_check',
      sql`${table.kind} = 'context' or not (${table.startsJob} or ${table.outlastsJob} or ${table.filledById} is not null)`,
    ),
    check(
      'parameters_filled_check',
      sql`${table.filledById} is null or (not ${table.startsJob} and ${table.filledById} <> ${table.id})`,
    ),
    check('parameters_recorded_on_check', oneOf(table.recordedOn, recordedOn)),
    // Only what a device holds can start or outlast a job.
    check(
      'parameters_entry_rules_check',
      sql`${table.recordedOn} = 'device' or (${table.kind} = 'context' and not ${table.startsJob} and not ${table.outlastsJob})`,
    ),
    index('parameters_filled_by_idx').on(table.filledById),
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
    /** A job can't start, nor a stop or reject be saved, without it. */
    required: boolean('required').default(false).notNull(),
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
