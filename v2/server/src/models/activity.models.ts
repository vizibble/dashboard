import { entryKeys } from '@vizibble/shared/context';
import { and, asc, eq, gt, isNull, lt, sql } from 'drizzle-orm';

import { db } from '@/db/client';
import { device, deviceStop, deviceTemplate } from '@/db/schema';
import type { MinuteData } from '@/lib/activity/build-activity';
import type { ContextChangeValues } from '@/models/context.models';
import { entryValuesColumn, setEntryValuesQuery, textOf } from '@/models/entries.models';

// Stops

function selectStops() {
  return db
    .select({
      id: deviceStop.id,
      device_id: deviceStop.deviceId,
      starts_at: deviceStop.startsAt,
      ends_at: deviceStop.endsAt,
      note: deviceStop.note,
      values: entryValuesColumn('stop'),
    })
    .from(deviceStop);
}

type StopRow = Awaited<ReturnType<typeof selectStops>>[number];

const withReason = (row: StopRow) => ({ ...row, reason: textOf(row.values, entryKeys.stopReason) });

export async function listDeviceStopsQuery(deviceId: string, from: Date, to: Date) {
  const rows = await selectStops()
    .where(and(eq(deviceStop.deviceId, deviceId), lt(deviceStop.startsAt, to), gt(deviceStop.endsAt, from)))
    .orderBy(asc(deviceStop.startsAt));

  return rows.map(withReason);
}

export async function findStopQuery(id: string, organisationId: string) {
  const [row] = await selectStops().where(
    and(eq(deviceStop.id, id), eq(deviceStop.organizationId, organisationId)),
  );

  return row && withReason(row);
}

export function insertStopQuery(stop: typeof deviceStop.$inferInsert, values: ContextChangeValues[]) {
  return db.transaction(async (tx) => {
    await tx.insert(deviceStop).values(stop);
    await setEntryValuesQuery({ stopId: stop.id }, values, tx);
  });
}

export function updateStopQuery(
  id: string,
  organisationId: string,
  stop: Pick<typeof deviceStop.$inferInsert, 'startsAt' | 'endsAt' | 'note'>,
  values: ContextChangeValues[],
) {
  return db.transaction(async (tx) => {
    const [row] = await tx
      .update(deviceStop)
      .set(stop)
      .where(and(eq(deviceStop.id, id), eq(deviceStop.organizationId, organisationId)))
      .returning({ id: deviceStop.id });

    if (row) {
      await setEntryValuesQuery({ stopId: id }, values, tx);
    }
  });
}

export async function deleteStopQuery(id: string, organisationId: string) {
  const [row] = await db
    .delete(deviceStop)
    .where(and(eq(deviceStop.id, id), eq(deviceStop.organizationId, organisationId)))
    .returning({ id: deviceStop.id });

  return row;
}

/** The running-rule reading per minute, starting a little before `from` so the first minute has context. */
export async function listRunMinutesQuery(
  deviceId: string,
  metricKey: string,
  from: Date,
  to: Date,
  offAfterMs: number,
) {
  const lookback = new Date(from.getTime() - offAfterMs);

  // Booleans (motor on/off) count as 1 and 0, so 'above 0.5' works for them.
  const value = sql`coalesce(value_numeric::float8, value_boolean::int::float8)`;

  const rows = await db.execute<{ minute: string; first: number; last: number; avg: number }>(sql`
    select extract(epoch from time_bucket('1 minute', timestamp)) * 1000 as minute,
      first(${value}, timestamp) as first, last(${value}, timestamp) as last, avg(${value}) as avg
    from telemetry
    where device_id = ${deviceId} and metric_key = ${metricKey}
      and timestamp >= ${lookback.toISOString()} and timestamp < ${to.toISOString()}
      and (value_numeric is not null or value_boolean is not null)
    group by 1 order by 1`);

  return rows.map((row): MinuteData => ({
    minute: Number(row.minute),
    first: Number(row.first),
    last: Number(row.last),
    avg: Number(row.avg),
  }));
}

/** Shift occurrences overlapping [from, to) in the organisation's timezone; null when no shifts are set. */
export async function listShiftWindowsQuery(organisationId: string, timezone: string, from: Date, to: Date) {
  const local = (date: Date) => sql`(${date.toISOString()}::timestamptz at time zone ${timezone})`;

  const rows = await db.execute<{
    shift_count: number;
    name: string | null;
    starts: string | null;
    ends: string | null;
  }>(sql`
    with occurrences as (
      select s.name, (d + s.start_time::interval) at time zone ${timezone} as starts,
        (d + s.start_time::interval
          + case when s.end_time > s.start_time then s.end_time - s.start_time
                 else s.end_time - s.start_time + interval '24 hours' end) at time zone ${timezone} as ends
      from organisation_shifts s
      cross join generate_series(
        date_trunc('day', ${local(from)}) - interval '1 day', date_trunc('day', ${local(to)}), interval '1 day'
      ) as d
      where s.organization_id = ${organisationId}
    )
    select (select count(*)::int from organisation_shifts where organization_id = ${organisationId}) as shift_count,
      o.name, o.starts, o.ends
    from (select 1) one
    left join occurrences o on o.ends > ${from.toISOString()}::timestamptz and o.starts < ${to.toISOString()}::timestamptz`);

  if (!rows[0] || rows[0].shift_count === 0) {
    return null;
  }

  return rows.flatMap((row) =>
    row.starts && row.ends
      ? [{ name: row.name ?? '', from: new Date(row.starts), to: new Date(row.ends) }]
      : [],
  );
}

/** How much of a field that adds up was made in each minute with a value, by the minute's start. */
export async function listOutputMinutesQuery(deviceId: string, metricKey: string, from: Date, to: Date) {
  const rows = await db.execute<{ minute: string; made: number }>(sql`
    select extract(epoch from time_bucket('1 minute', timestamp)) * 1000 as minute, sum(value_numeric) as made
    from telemetry
    where device_id = ${deviceId} and metric_key = ${metricKey} and value_numeric is not null
      and timestamp >= ${from.toISOString()} and timestamp < ${to.toISOString()}
    group by 1`);

  return new Map(rows.map((row) => [Number(row.minute), Number(row.made)]));
}

/** The running rule and output field from the device's template. */
export async function findRunRuleQuery(deviceId: string, organisationId: string) {
  const [row] = await db
    .select({
      metricKey: deviceTemplate.runMetricKey,
      rule: deviceTemplate.runRule,
      threshold: deviceTemplate.runThreshold,
      offAfterMinutes: deviceTemplate.offAfterMinutes,
      idleAfterMinutes: deviceTemplate.idleAfterMinutes,
      outputKey: deviceTemplate.outputMetricKey,
    })
    .from(device)
    .innerJoin(deviceTemplate, eq(device.templateId, deviceTemplate.id))
    .where(and(eq(device.id, deviceId), eq(device.organizationId, organisationId), isNull(device.deletedAt)));

  return row;
}
