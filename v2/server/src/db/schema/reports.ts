import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  foreignKey,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  time,
  timestamp,
  unique,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

import { user } from './auth';
import { dashboard } from './dashboards';
import { organization } from './organisation';

// --- Reports ---------------------------------------------------------------

/**
 * A scheduled email report. The schedule runs in `timezone`; `period` decides which window
 * of data each run covers.
 */
export const report = pgTable(
  'email_reports',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id')
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    subject: text('subject').notNull(),
    // The dashboard the email shows; its widgets become the email's sections.
    dashboardId: text('dashboard_id').notNull(),
    // Optional note shown above the dashboard.
    message: text('message'),
    enabled: boolean('enabled').default(true).notNull(),
    frequency: text('frequency').notNull(),
    sendTime: time('send_time').notNull(),
    dayOfMonth: integer('day_of_month'),
    period: text('period').notNull(),
    createdBy: text('created_by').references(() => user.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    unique('email_reports_organization_id_id_unique').on(table.organizationId, table.id),
    check('email_reports_frequency_check', sql`${table.frequency} in ('daily', 'weekly', 'monthly')`),
    check(
      'email_reports_period_check',
      sql`${table.period} in ('yesterday', 'last_7_days', 'previous_week', 'last_30_days', 'previous_month', 'month_to_date')`,
    ),
    check(
      'email_reports_day_of_month_check',
      sql`(${table.frequency} = 'monthly') = (${table.dayOfMonth} is not null)
        and (${table.dayOfMonth} is null or ${table.dayOfMonth} between 1 and 28)`,
    ),
    index('email_reports_organization_idx').on(table.organizationId),
    foreignKey({
      name: 'email_reports_dashboard_same_organization_fk',
      columns: [table.organizationId, table.dashboardId],
      foreignColumns: [dashboard.organizationId, dashboard.id],
    }).onDelete('restrict'),
    index('email_reports_dashboard_idx').on(table.dashboardId),
  ],
);

/** Days a weekly report goes out: 0 = Sunday … 6 = Saturday. */
export const reportWeekday = pgTable(
  'email_report_weekdays',
  {
    organizationId: text('organization_id').notNull(),
    reportId: text('report_id').notNull(),
    weekday: integer('weekday').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.reportId, table.weekday] }),
    foreignKey({
      name: 'email_report_weekdays_report_same_organization_fk',
      columns: [table.organizationId, table.reportId],
      foreignColumns: [report.organizationId, report.id],
    }).onDelete('cascade'),
    check('email_report_weekdays_weekday_check', sql`${table.weekday} between 0 and 6`),
  ],
);

export const reportRecipient = pgTable(
  'email_report_recipients',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id').notNull(),
    reportId: text('report_id').notNull(),
    email: text('email').notNull(),
    kind: text('kind').default('to').notNull(),
  },
  (table) => [
    foreignKey({
      name: 'email_report_recipients_report_same_organization_fk',
      columns: [table.organizationId, table.reportId],
      foreignColumns: [report.organizationId, report.id],
    }).onDelete('cascade'),
    check('email_report_recipients_kind_check', sql`${table.kind} in ('to', 'cc', 'bcc')`),
    unique('email_report_recipients_report_email_unique').on(table.reportId, table.email),
  ],
);

/**
 * One execution of a report. `queue_job_id` is the BullMQ job that produced it, so a retried job
 * reuses its run instead of logging a second one.
 */
export const reportRun = pgTable(
  'email_report_runs',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id').notNull(),
    reportId: text('report_id').notNull(),
    queueJobId: text('queue_job_id'),
    trigger: text('trigger').notNull(),
    status: text('status').default('queued').notNull(),
    periodFrom: timestamp('period_from', { withTimezone: true }),
    periodTo: timestamp('period_to', { withTimezone: true }),
    recipientCount: integer('recipient_count').default(0).notNull(),
    error: text('error'),
    requestedBy: text('requested_by').references(() => user.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    finishedAt: timestamp('finished_at', { withTimezone: true }),
  },
  (table) => [
    foreignKey({
      name: 'email_report_runs_report_same_organization_fk',
      columns: [table.organizationId, table.reportId],
      foreignColumns: [report.organizationId, report.id],
    }).onDelete('cascade'),
    check('email_report_runs_trigger_check', sql`${table.trigger} in ('scheduled', 'manual', 'test')`),
    check(
      'email_report_runs_status_check',
      sql`${table.status} in ('queued', 'rendering', 'sending', 'sent', 'failed', 'skipped')`,
    ),
    // A finished run has a finish time, and only a finished run does.
    check(
      'email_report_runs_finished_check',
      sql`(${table.status} in ('sent', 'failed', 'skipped')) = (${table.finishedAt} is not null)`,
    ),
    check(
      'email_report_runs_period_order_check',
      sql`${table.periodFrom} is null or ${table.periodTo} is null or ${table.periodFrom} < ${table.periodTo}`,
    ),
    check('email_report_runs_recipient_count_check', sql`${table.recipientCount} >= 0`),
    uniqueIndex('email_report_runs_queue_job_id_unique').on(table.queueJobId),
    index('email_report_runs_report_created_idx').on(table.reportId, table.createdAt),
  ],
);
