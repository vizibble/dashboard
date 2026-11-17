import type { AlertFrequency } from '@vizibble/shared/alerts';
import { sql } from 'drizzle-orm';

import { db } from '@/db/client';
import type { Calendar } from '@/lib/analytics/time-range';
import { resolveReportWindow } from '@/lib/reports/report-period';
import type { CheckedPeriod } from '@/models/alerts.models';

/**
 * The latest finished hour, day or week in the organisation's timezone, as [from, to). Days
 * and weeks start at the production-day start, like dashboards and reports.
 */
export async function lastFinishedPeriod(
  frequency: Exclude<AlertFrequency, 'instant'>,
  calendar: Calendar,
  now = new Date(),
): Promise<CheckedPeriod> {
  if (frequency === 'daily' || frequency === 'weekly') {
    const { from, to } = await resolveReportWindow(
      frequency === 'daily' ? 'yesterday' : 'previous_week',
      calendar.timezone,
      calendar.dayStart,
      now,
    );

    return { from, to };
  }
  const local = sql`(${now.toISOString()}::timestamptz at time zone ${calendar.timezone})`;

  const [row] = await db.execute<{ from: string; to: string }>(sql`
    select ((date_trunc('hour', ${local}) - interval '1 hour') at time zone ${calendar.timezone}) as "from",
           (date_trunc('hour', ${local}) at time zone ${calendar.timezone}) as "to"`);

  if (!row) {
    throw new Error('Failed to resolve the alert period');
  }

  return { from: new Date(row.from), to: new Date(row.to) };
}
