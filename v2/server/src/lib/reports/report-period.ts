import type { ReportPeriod } from '@vizibble/shared/reports';
import { sql, type SQL } from 'drizzle-orm';

import { db } from '@/db/client';

export type ReportWindow = { from: Date; to: Date; label: string };

/**
 * The window a run reports on, in the report's timezone. Days start at the organisation's
 * production-day start, like dashboard calendar ranges, and are computed on local wall-clock
 * time in PostgreSQL so DST days keep their real length. Ranges are half-open: [from, to).
 */
export async function resolveReportWindow(
  period: ReportPeriod,
  timezone: string,
  dayStart: string,
  now = new Date(),
): Promise<ReportWindow> {
  const local = sql`(${now.toISOString()}::timestamptz at time zone ${timezone})`;

  const offset = sql`${dayStart}::interval`;

  const startOf = (unit: 'day' | 'week' | 'month') =>
    sql`(date_trunc(${unit}, ${local} - ${offset}) + ${offset})`;

  const day = startOf('day');

  const bounds: Record<ReportPeriod, [SQL, SQL]> = {
    yesterday: [sql`${day} - interval '1 day'`, day],
    last_7_days: [sql`${day} - interval '7 days'`, day],
    previous_week: [sql`${startOf('week')} - interval '7 days'`, startOf('week')],
    last_30_days: [sql`${day} - interval '30 days'`, day],
    previous_month: [sql`${startOf('month')} - interval '1 month'`, startOf('month')],
    month_to_date: [startOf('month'), local],
  };

  const [from, to] = bounds[period];

  const [row] = await db.execute<{ from: string; to: string }>(
    sql`select ((${from}) at time zone ${timezone}) as "from", ((${to}) at time zone ${timezone}) as "to"`,
  );

  if (!row) {
    throw new Error('Failed to resolve the report period');
  }

  const window = { from: new Date(row.from), to: new Date(row.to) };

  return { ...window, label: windowLabel(window, timezone, dayStart) };
}

/** "Mon 3 Nov 2026" or "3 Nov – 9 Nov 2026", in the report's timezone. */
function windowLabel(window: { from: Date; to: Date }, timezone: string, dayStart: string) {
  // A production day starting at 06:00 is still one day, named by the date it starts on.
  const [hours = 0, minutes = 0] = dayStart.split(':').map(Number);

  const offset = (hours * 60 + minutes) * 60_000;

  const from = new Date(window.from.getTime() - offset);

  const to = new Date(window.to.getTime() - offset);

  // en-GB puts a comma after the weekday ("Mon, 16 Nov"); emails read better without it.
  const format = (date: Date) =>
    new Intl.DateTimeFormat('en-GB', {
      timeZone: timezone,
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    })
      .format(date)
      .replace(',', '');

  // `to` is exclusive; the last covered moment names the final day.
  const last = new Date(to.getTime() - 1);

  const first = format(from);

  const end = format(last);

  return first === end ? first : `${first} – ${end}`;
}
