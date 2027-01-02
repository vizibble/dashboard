import { relations, sql } from 'drizzle-orm';
import {
  check,
  doublePrecision,
  foreignKey,
  index,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

import { user } from './auth';
import { device } from './devices';

/**
 * What is to be made. When it was made is in its runs, so its state follows from them: no run yet is
 * planned, a run without an end is running, ended runs are paused until `closed_at` is set.
 */
export const job = pgTable(
  'jobs',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id').notNull(),
    /** Where it is planned. A run has its own device, as a job can move. */
    deviceId: text('device_id').notNull(),
    plannedStart: timestamp('planned_start', { withTimezone: true }),
    plannedEnd: timestamp('planned_end', { withTimezone: true }),
    closedAt: timestamp('closed_at', { withTimezone: true }),
    createdBy: text('created_by').references(() => user.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    foreignKey({
      name: 'jobs_device_same_organization_fk',
      columns: [table.organizationId, table.deviceId],
      foreignColumns: [device.organizationId, device.id],
    }).onDelete('cascade'),
    index('jobs_organization_open_idx')
      .on(table.organizationId)
      .where(sql`${table.closedAt} is null`),
    index('jobs_organization_planned_idx').on(table.organizationId, table.plannedStart),
    index('jobs_device_idx').on(table.deviceId),
    check(
      'jobs_planned_range_check',
      sql`${table.plannedEnd} is null or ${table.plannedEnd} > ${table.plannedStart}`,
    ),
  ],
);

/**
 * One stretch of a job on one device, from `started_at` to `ended_at` (null while it runs). Its details
 * are the device's context between those times, so they live in one place.
 */
export const jobRun = pgTable(
  'job_runs',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id').notNull(),
    jobId: text('job_id')
      .notNull()
      .references(() => job.id, { onDelete: 'cascade' }),
    deviceId: text('device_id').notNull(),
    startedAt: timestamp('started_at', { withTimezone: true }).notNull(),
    endedAt: timestamp('ended_at', { withTimezone: true }),
    createdBy: text('created_by').references(() => user.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    foreignKey({
      name: 'job_runs_device_same_organization_fk',
      columns: [table.organizationId, table.deviceId],
      foreignColumns: [device.organizationId, device.id],
    }).onDelete('cascade'),
    // Runs on one device never overlap: job_runs_device_no_overlap exclusion constraint (migration 0095).
    uniqueIndex('job_runs_device_open_unique')
      .on(table.deviceId)
      .where(sql`${table.endedAt} is null`),
    uniqueIndex('job_runs_device_started_unique').on(table.deviceId, table.startedAt),
    index('job_runs_job_idx').on(table.jobId, table.startedAt),
    index('job_runs_organization_started_idx').on(table.organizationId, table.startedAt),
    check(
      'job_runs_ends_after_start_check',
      sql`${table.endedAt} is null or ${table.endedAt} > ${table.startedAt}`,
    ),
  ],
);

/** Pieces rejected during a run, one row each time someone records some. The reason is an `entry_values` row. */
export const jobReject = pgTable(
  'job_rejects',
  {
    id: text('id').primaryKey(),
    jobRunId: text('job_run_id')
      .notNull()
      .references(() => jobRun.id, { onDelete: 'cascade' }),
    at: timestamp('at', { withTimezone: true }).notNull(),
    quantity: doublePrecision('quantity').notNull(),
    /** Who made them; only asked when the run had several operators. */
    operator: text('operator'),
    createdBy: text('created_by').references(() => user.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('job_rejects_job_run_idx').on(table.jobRunId),
    check('job_rejects_quantity_positive_check', sql`${table.quantity} > 0`),
  ],
);

export const jobRunRelations = relations(jobRun, ({ one }) => ({
  job: one(job, { fields: [jobRun.jobId], references: [job.id] }),
  device: one(device, { fields: [jobRun.deviceId], references: [device.id] }),
}));
