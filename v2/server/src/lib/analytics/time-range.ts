import type { BucketSize, TimeRange } from '@vizibble/shared/dashboards';
import { sql, type SQL } from 'drizzle-orm';

import { db } from '@/db/client';
import { ApiError } from '@/lib/core/http';

/**
 * Turns a dashboard time range into absolute UTC instants for one organisation.
 * Calendar ranges ("today", "this week") start at the production-day start and are computed
 * in PostgreSQL on local wall-clock time and converted back with AT TIME ZONE, so DST days are
 * 23 or 25 hours long as they should be.
 * Ranges are half-open: [from, to).
 */

const HOUR = 3_600_000;

const DAY = 24 * HOUR;

const RELATIVE_DURATIONS: Partial<Record<TimeRange, number>> = {
  '1h': HOUR,
  '6h': 6 * HOUR,
  '24h': DAY,
  '7d': 7 * DAY,
  '30d': 30 * DAY,
};

const MAX_RANGE_MS = 400 * DAY;

const MAX_BUCKETS = 1500;

const TARGET_BUCKETS = 240;

/** Approximate width, used only for sizing; real boundaries come from PostgreSQL. */
const BUCKET_MS: Record<Exclude<BucketSize, 'auto'>, number> = {
  '1m': 60_000,
  '5m': 5 * 60_000,
  '15m': 15 * 60_000,
  '1h': HOUR,
  '6h': 6 * HOUR,
  '1d': DAY,
  '1w': 7 * DAY,
};

export const BUCKET_INTERVAL: Record<Exclude<BucketSize, 'auto'>, string> = {
  '1m': '1 minute',
  '5m': '5 minutes',
  '15m': '15 minutes',
  '1h': '1 hour',
  '6h': '6 hours',
  '1d': '1 day',
  '1w': '1 week',
};

export type ResolvedRange = {
  from: Date;
  to: Date;
  previousFrom: Date;
  previousTo: Date;
};

/** Rolling ranges ("Last 24 hours") that may start part-way through a chart interval. */
export function isRollingRange(range: TimeRange) {
  return RELATIVE_DURATIONS[range] !== undefined;
}

export function resolveBucketSize(
  requested: BucketSize,
  range: { from: Date; to: Date },
): Exclude<BucketSize, 'auto'> {
  const span = range.to.getTime() - range.from.getTime();

  if (requested !== 'auto') {
    if (span / BUCKET_MS[requested] > MAX_BUCKETS) {
      throw new ApiError(400, 'Too many points for this time range. Choose a larger interval.');
    }

    return requested;
  }
  const sizes = Object.keys(BUCKET_MS) as Exclude<BucketSize, 'auto'>[];

  return sizes.find((size) => span / BUCKET_MS[size] <= TARGET_BUCKETS) ?? '1w';
}

/**
 * The organisation's clock: its timezone and when its production day starts ("HH:MM").
 * Shift ranges also read the organisation's shifts by id.
 */
export type Calendar = {
  organisationId: string;
  timezone: string;
  dayStart: string;
};

type Bounds = { from: SQL; to: SQL; previousFrom: SQL; previousTo: SQL };

export async function resolveTimeRange(
  calendar: Calendar,
  range: TimeRange,
  customFrom?: string | Date | null,
  customTo?: string | Date | null,
  // One instant for a whole dashboard, so its widgets agree on "now".
  now: Date = new Date(),
): Promise<ResolvedRange> {
  if (range === 'custom') {
    if (!customFrom || !customTo) {
      throw new ApiError(400, 'A custom range needs a start and an end.');
    }
    const from = new Date(customFrom);

    const to = new Date(customTo);

    return withShiftedPrevious(from, to);
  }

  const duration = RELATIVE_DURATIONS[range];

  if (duration !== undefined) {
    return withShiftedPrevious(new Date(now.getTime() - duration), now);
  }

  if (range === 'current_shift' || range === 'previous_shift') {
    return resolveShiftRange(calendar, range, now);
  }

  const { timezone } = calendar;

  const local = sql`(${now.toISOString()}::timestamptz at time zone ${timezone})`;

  const toUtc = (expression: SQL) => sql`((${expression}) at time zone ${timezone})`;

  // Calendar periods start at the production-day start (e.g. 06:00), not midnight.
  const offset = sql`${calendar.dayStart}::interval`;

  const startOf = (unit: 'day' | 'week' | 'month') =>
    sql`(date_trunc(${unit}, ${local} - ${offset}) + ${offset})`;

  let bounds: Bounds;

  switch (range) {
    case 'today':
      bounds = {
        from: toUtc(startOf('day')),
        to: toUtc(local),
        previousFrom: toUtc(sql`${startOf('day')} - interval '1 day'`),
        previousTo: toUtc(sql`${local} - interval '1 day'`),
      };
      break;
    case 'yesterday':
      bounds = {
        from: toUtc(sql`${startOf('day')} - interval '1 day'`),
        to: toUtc(startOf('day')),
        previousFrom: toUtc(sql`${startOf('day')} - interval '2 days'`),
        previousTo: toUtc(sql`${startOf('day')} - interval '1 day'`),
      };
      break;
    case 'this_week':
      bounds = {
        from: toUtc(startOf('week')),
        to: toUtc(local),
        previousFrom: toUtc(sql`${startOf('week')} - interval '7 days'`),
        previousTo: toUtc(sql`${local} - interval '7 days'`),
      };
      break;
    case 'this_month':
      bounds = {
        from: toUtc(startOf('month')),
        to: toUtc(local),
        previousFrom: toUtc(sql`${startOf('month')} - interval '1 month'`),
        previousTo: toUtc(sql`${local} - interval '1 month'`),
      };
      break;
    default:
      throw new ApiError(400, 'Unsupported time range.');
  }

  const [row] = await db.execute<{
    from: string;
    to: string;
    previous_from: string;
    previous_to: string;
  }>(
    sql`select ${bounds.from} as "from", ${bounds.to} as "to",
      ${bounds.previousFrom} as previous_from, ${bounds.previousTo} as previous_to`,
  );

  if (!row) {
    throw new Error('Failed to resolve time range');
  }

  return checked({
    from: new Date(row.from),
    to: new Date(row.to),
    previousFrom: new Date(row.previous_from),
    previousTo: new Date(row.previous_to),
  });
}

/**
 * "Current shift": from the running shift's start until now, compared with the same elapsed
 * time into the shift before. "Previous shift": the last finished shift, compared with the
 * one before it. Shift occurrences are generated for the last three local days, so shifts
 * that cross midnight are found too.
 */
async function resolveShiftRange(
  calendar: Calendar,
  range: 'current_shift' | 'previous_shift',
  now: Date,
): Promise<ResolvedRange> {
  const { timezone, organisationId } = calendar;

  const local = sql`(${now.toISOString()}::timestamptz at time zone ${timezone})`;

  const [row] = await db.execute<{
    shift_count: number;
    current_start: string | null;
    previous_start: string | null;
    previous_end: string | null;
    before_start: string | null;
    before_end: string | null;
  }>(sql`
    with occurrences as (
      select d + s.start_time::interval as starts,
        d + s.start_time::interval
          + case when s.end_time > s.start_time then s.end_time - s.start_time
                 else s.end_time - s.start_time + interval '24 hours' end as ends
      from organisation_shifts s
      cross join generate_series(
        date_trunc('day', ${local}) - interval '3 days', date_trunc('day', ${local}), interval '1 day'
      ) as d
      where s.organization_id = ${organisationId}
    ),
    running as (
      select starts from occurrences
      where starts <= ${local} and ${local} < ends
      order by starts desc limit 1
    ),
    finished as (
      select starts, ends, row_number() over (order by ends desc) as n
      from occurrences
      where ends <= coalesce((select starts from running), ${local})
    )
    select
      (select count(*)::int from organisation_shifts where organization_id = ${organisationId}) as shift_count,
      (select starts at time zone ${timezone} from running) as current_start,
      (select starts at time zone ${timezone} from finished where n = 1) as previous_start,
      (select ends at time zone ${timezone} from finished where n = 1) as previous_end,
      (select starts at time zone ${timezone} from finished where n = 2) as before_start,
      (select ends at time zone ${timezone} from finished where n = 2) as before_end`);

  if (!row || row.shift_count === 0) {
    throw new ApiError(400, 'No shifts are set up yet. Add them in Settings.');
  }
  const at = (value: string | null) => (value ? new Date(value) : null);

  const currentStart = at(row.current_start);

  const previousStart = at(row.previous_start);

  const previousEnd = at(row.previous_end);

  const beforeStart = at(row.before_start);

  const beforeEnd = at(row.before_end);

  if (range === 'current_shift') {
    if (!currentStart) {
      throw new ApiError(400, 'No shift is running right now.');
    }
    if (!previousStart) {
      return withShiftedPrevious(currentStart, now);
    }
    const elapsed = now.getTime() - currentStart.getTime();

    return checked({
      from: currentStart,
      to: now,
      previousFrom: previousStart,
      previousTo: new Date(previousStart.getTime() + elapsed),
    });
  }

  if (!previousStart || !previousEnd) {
    throw new ApiError(400, 'No shift has finished yet.');
  }
  if (!beforeStart || !beforeEnd) {
    return withShiftedPrevious(previousStart, previousEnd);
  }

  return checked({ from: previousStart, to: previousEnd, previousFrom: beforeStart, previousTo: beforeEnd });
}

function withShiftedPrevious(from: Date, to: Date): ResolvedRange {
  const span = to.getTime() - from.getTime();

  return checked({
    from,
    to,
    previousFrom: new Date(from.getTime() - span),
    previousTo: from,
  });
}

function checked(range: ResolvedRange): ResolvedRange {
  const span = range.to.getTime() - range.from.getTime();

  if (!(span > 0)) {
    throw new ApiError(400, 'The time range is empty.');
  }
  if (span > MAX_RANGE_MS) {
    throw new ApiError(400, 'Time ranges can cover at most 400 days.');
  }

  return range;
}

/** `days` production days from `date` (YYYY-MM-DD; today without one), as the organisation counts its days. */
export async function resolveProductionDays(calendar: Calendar, date: string | undefined, days: number) {
  const { timezone, dayStart } = calendar;

  const [row] = await db.execute<{ date: string; today: string; from: string; to: string }>(sql`
    select to_char(d.day, 'YYYY-MM-DD') as date, to_char(d.today, 'YYYY-MM-DD') as today,
      (d.day + ${dayStart}::interval) at time zone ${timezone} as "from",
      (d.day + make_interval(days => ${days}::int) + ${dayStart}::interval) at time zone ${timezone} as "to"
    from (
      select t.today, coalesce(${date ?? null}::timestamp, t.today) as day
      from (select date_trunc('day', (now() at time zone ${timezone}) - ${dayStart}::interval) as today) t
    ) d`);

  if (!row) {
    throw new Error('Failed to resolve production days');
  }

  return { date: row.date, today: row.today, from: new Date(row.from), to: new Date(row.to) };
}
