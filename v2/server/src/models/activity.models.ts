import { and, asc, eq, gt, isNull, lt, sql } from 'drizzle-orm';

import { db } from '@/db/client';
import { device, deviceStop, deviceTemplate, stopReason } from '@/db/schema';
import type { MinuteData } from '@/lib/activity/build-activity';

// Stop reasons

const reasonColumns = { id: stopReason.id, name: stopReason.name, planned: stopReason.planned };

export function listStopReasonsQuery(organisationId: string) {
  return db
    .select(reasonColumns)
    .from(stopReason)
    .where(eq(stopReason.organizationId, organisationId))
    .orderBy(stopReason.name);
}

export async function findStopReasonQuery(id: string, organisationId: string) {
  const [row] = await db
    .select(reasonColumns)
    .from(stopReason)
    .where(and(eq(stopReason.id, id), eq(stopReason.organizationId, organisationId)));

  return row;
}

/** Adds a reason; undefined when one with that name already exists. */
export async function insertStopReasonQuery(values: typeof stopReason.$inferInsert) {
  const [row] = await db.insert(stopReason).values(values).onConflictDoNothing().returning(reasonColumns);

  return row;
}

export async function updateStopReasonQuery(
  id: string,
  organisationId: string,
  values: Partial<Pick<typeof stopReason.$inferInsert, 'name' | 'planned'>>,
) {
  const [row] = await db
    .update(stopReason)
    .set(values)
    .where(and(eq(stopReason.id, id), eq(stopReason.organizationId, organisationId)))
    .returning(reasonColumns);

  return row;
}

export async function countStopsWithReasonQuery(reasonId: string, organisationId: string) {
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(deviceStop)
    .where(and(eq(deviceStop.reasonId, reasonId), eq(deviceStop.organizationId, organisationId)));

  return row?.count ?? 0;
}

export async function deleteStopReasonQuery(id: string, organisationId: string) {
  const [row] = await db
    .delete(stopReason)
    .where(and(eq(stopReason.id, id), eq(stopReason.organizationId, organisationId)))
    .returning({ id: stopReason.id });

  return row;
}

// Stops

function selectStops() {
  return db
    .select({
      id: deviceStop.id,
      device_id: deviceStop.deviceId,
      reason_id: deviceStop.reasonId,
      reason: stopReason.name,
      planned: stopReason.planned,
      starts_at: deviceStop.startsAt,
      ends_at: deviceStop.endsAt,
      note: deviceStop.note,
    })
    .from(deviceStop)
    .innerJoin(stopReason, eq(deviceStop.reasonId, stopReason.id));
}

export function listDeviceStopsQuery(deviceId: string, from: Date, to: Date) {
  return selectStops()
    .where(and(eq(deviceStop.deviceId, deviceId), lt(deviceStop.startsAt, to), gt(deviceStop.endsAt, from)))
    .orderBy(asc(deviceStop.startsAt));
}

export async function findStopQuery(id: string, organisationId: string) {
  const [row] = await selectStops().where(
    and(eq(deviceStop.id, id), eq(deviceStop.organizationId, organisationId)),
  );

  return row;
}

export function insertStopQuery(values: typeof deviceStop.$inferInsert) {
  return db.insert(deviceStop).values(values);
}

export function updateStopQuery(
  id: string,
  organisationId: string,
  values: Partial<Pick<typeof deviceStop.$inferInsert, 'reasonId' | 'startsAt' | 'endsAt' | 'note'>>,
) {
  return db
    .update(deviceStop)
    .set(values)
    .where(and(eq(deviceStop.id, id), eq(deviceStop.organizationId, organisationId)));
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

  const rows = await db.execute<{ shift_count: number; starts: string | null; ends: string | null }>(sql`
    with occurrences as (
      select (d + s.start_time::interval) at time zone ${timezone} as starts,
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
      o.starts, o.ends
    from (select 1) one
    left join occurrences o on o.ends > ${from.toISOString()}::timestamptz and o.starts < ${to.toISOString()}::timestamptz`);

  if (!rows[0] || rows[0].shift_count === 0) {
    return null;
  }

  return rows.flatMap((row) =>
    row.starts && row.ends ? [{ from: new Date(row.starts), to: new Date(row.ends) }] : [],
  );
}

/** The running rule and reject counter from the device's template. */
export async function findRunRuleQuery(deviceId: string, organisationId: string) {
  const [row] = await db
    .select({
      metricKey: deviceTemplate.runMetricKey,
      rule: deviceTemplate.runRule,
      threshold: deviceTemplate.runThreshold,
      offAfterMinutes: deviceTemplate.offAfterMinutes,
    })
    .from(device)
    .innerJoin(deviceTemplate, eq(device.templateId, deviceTemplate.id))
    .where(and(eq(device.id, deviceId), eq(device.organizationId, organisationId), isNull(device.deletedAt)));

  return row;
}
