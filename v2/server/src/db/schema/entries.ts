import { sql } from 'drizzle-orm';
import { check, doublePrecision, index, pgTable, text, unique } from 'drizzle-orm/pg-core';

import { deviceStop } from './activity';
import { job, jobReject } from './jobs';
import { parameter } from './templates';

/** What was filled in on one stop, reject or planned job: its reason, item… One row per key. */
export const entryValue = pgTable(
  'entry_values',
  {
    id: text('id').primaryKey(),
    stopId: text('stop_id').references(() => deviceStop.id, { onDelete: 'cascade' }),
    rejectId: text('reject_id').references(() => jobReject.id, { onDelete: 'cascade' }),
    /** Details of a job that has not started. Once it runs, they are its device's context. */
    jobId: text('job_id').references(() => job.id, { onDelete: 'cascade' }),
    parameterId: text('parameter_id')
      .notNull()
      .references(() => parameter.id, { onDelete: 'restrict' }),
    valueText: text('value_text'),
    valueNumber: doublePrecision('value_number'),
  },
  (table) => [
    unique('entry_values_stop_parameter_unique').on(table.stopId, table.parameterId),
    unique('entry_values_reject_parameter_unique').on(table.rejectId, table.parameterId),
    unique('entry_values_job_parameter_unique').on(table.jobId, table.parameterId),
    index('entry_values_parameter_idx').on(table.parameterId),
    check(
      'entry_values_one_entry_check',
      sql`num_nonnulls(${table.stopId}, ${table.rejectId}, ${table.jobId}) = 1`,
    ),
    check('entry_values_one_value_check', sql`num_nonnulls(${table.valueText}, ${table.valueNumber}) = 1`),
  ],
);
