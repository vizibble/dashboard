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
 * A job on one device from `started_at` to `ended_at` (null while it runs). Its values are the
 * device's context between those times, so they live in one place.
 */
export const jobCard = pgTable(
  'job_cards',
  {
    id: text('id').primaryKey(),
    organizationId: text('organization_id').notNull(),
    deviceId: text('device_id').notNull(),
    startedAt: timestamp('started_at', { withTimezone: true }).notNull(),
    endedAt: timestamp('ended_at', { withTimezone: true }),
    /** paused: ended to be continued later; `remaining` is what was left of the target. */
    status: text('status', { enum: ['running', 'paused', 'ended'] })
      .default('running')
      .notNull(),
    remaining: doublePrecision('remaining'),
    createdBy: text('created_by').references(() => user.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    foreignKey({
      name: 'job_cards_device_same_organization_fk',
      columns: [table.organizationId, table.deviceId],
      foreignColumns: [device.organizationId, device.id],
    }).onDelete('cascade'),
    // Jobs on one device never overlap: job_cards_device_no_overlap exclusion constraint (migration 0082).
    uniqueIndex('job_cards_device_open_unique')
      .on(table.deviceId)
      .where(sql`${table.endedAt} is null`),
    uniqueIndex('job_cards_device_started_unique').on(table.deviceId, table.startedAt),
    index('job_cards_device_ended_idx').on(table.deviceId, table.endedAt),
    index('job_cards_organization_started_idx').on(table.organizationId, table.startedAt),
    check('job_cards_status_check', sql`${table.status} in ('running', 'paused', 'ended')`),
    // Only a running job has no end.
    check('job_cards_running_check', sql`(${table.status} = 'running') = (${table.endedAt} is null)`),
    check(
      'job_cards_ends_after_start_check',
      sql`${table.endedAt} is null or ${table.endedAt} > ${table.startedAt}`,
    ),
  ],
);

/** Pieces rejected on a job, one row each time someone records some. The reason is one of its `entry_values`. */
export const jobReject = pgTable(
  'job_rejects',
  {
    id: text('id').primaryKey(),
    jobCardId: text('job_card_id')
      .notNull()
      .references(() => jobCard.id, { onDelete: 'cascade' }),
    at: timestamp('at', { withTimezone: true }).notNull(),
    quantity: doublePrecision('quantity').notNull(),
    /** Who made them; only asked when the job had several operators. */
    operator: text('operator'),
    createdBy: text('created_by').references(() => user.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('job_rejects_job_card_idx').on(table.jobCardId),
    check('job_rejects_quantity_positive_check', sql`${table.quantity} > 0`),
  ],
);

export const jobCardRelations = relations(jobCard, ({ one }) => ({
  device: one(device, { fields: [jobCard.deviceId], references: [device.id] }),
}));
