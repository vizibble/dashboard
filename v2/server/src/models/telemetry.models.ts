import { and, asc, desc, eq, gt, gte, inArray, isNull, lt, lte, or, sql } from 'drizzle-orm';

import { db } from '@/db/client';
import { device, telemetry } from '@/db/schema';

export async function insertReadingsQuery(
  deviceId: string,
  readings: Omit<typeof telemetry.$inferInsert, 'deviceId'>[],
) {
  return db.transaction(async (tx) => {
    // A reading already stored for this device, metric and instant is kept as is,
    // so devices can safely retry a batch.
    await tx
      .insert(telemetry)
      .values(readings.map((reading) => ({ ...reading, deviceId })))
      .onConflictDoNothing();
    // Arrival time, not reading time: backfilled readings must not make a device look online.
    // At most once a minute (offline means 10 minutes silent), so chatty devices
    // don't rewrite their row every batch.
    await tx
      .update(device)
      .set({ lastSeenAt: sql`now()` })
      .where(
        and(
          eq(device.id, deviceId),
          or(isNull(device.lastSeenAt), lt(device.lastSeenAt, sql`now() - interval '1 minute'`)),
        ),
      );
  });
}

export function listOrganisationTelemetryQuery(
  organisationId: string,
  filters: {
    deviceId?: string;
    metricKey?: string;
    from?: Date;
    to?: Date;
    limit: number;
  },
) {
  const conditions = [eq(device.organizationId, organisationId)];

  if (filters.deviceId) {
    conditions.push(eq(telemetry.deviceId, filters.deviceId));
  }
  if (filters.metricKey) {
    conditions.push(eq(telemetry.metricKey, filters.metricKey));
  }
  if (filters.from) {
    conditions.push(gte(telemetry.timestamp, filters.from));
  }
  if (filters.to) {
    conditions.push(lte(telemetry.timestamp, filters.to));
  }

  return db
    .select({
      deviceId: telemetry.deviceId,
      metricKey: telemetry.metricKey,
      timestamp: telemetry.timestamp,
      valueNumeric: telemetry.valueNumeric,
      valueText: telemetry.valueText,
      valueBoolean: telemetry.valueBoolean,
    })
    .from(telemetry)
    .innerJoin(device, eq(telemetry.deviceId, device.id))
    .where(and(...conditions))
    .orderBy(desc(telemetry.timestamp), asc(telemetry.metricKey))
    .limit(filters.limit);
}

const inList = (values: string[]) =>
  sql.join(
    values.map((value) => sql`${value}`),
    sql`, `,
  );

/** When the first reading of any of these fields after `after` was taken. */
export async function nextReadingQuery(deviceId: string, keys: string[], after: Date) {
  const [row] = await db
    .select({ at: telemetry.timestamp })
    .from(telemetry)
    .where(
      and(
        eq(telemetry.deviceId, deviceId),
        inArray(telemetry.metricKey, keys),
        gt(telemetry.timestamp, after),
      ),
    )
    .orderBy(asc(telemetry.timestamp))
    .limit(1);

  return row?.at;
}

type CalculationInput = {
  readings: { key: string; at: number; value: number }[];
  context: { key: string; at: number; value: number | null }[];
  previous: Map<string, number>;
};

/** Rows per insert: 4 values each, well under the 65,535 a statement takes. */
const INSERT_ROWS = 5000;

/**
 * Reads what calculated fields need in [from, to], and replaces their stored values with what `work`
 * makes of it. One at a time per device, so a job corrected while readings arrive can't leave old values.
 */
export function replaceCalculatedQuery(
  range: { deviceId: string; keys: string[]; rises: string[]; fields: string[]; from: Date; to: Date },
  work: (input: CalculationInput) => CalculationInput['readings'],
) {
  const { deviceId, keys, rises, fields } = range;

  const from = sql`${range.from.toISOString()}::timestamptz`;

  const to = sql`${range.to.toISOString()}::timestamptz`;

  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${deviceId}, 0))`);

    type Row<T> = { key: string; at: string; value: T };

    const readings = await tx.execute<Row<number>>(sql`
      select metric_key as key, extract(epoch from timestamp) * 1000 as at, value_numeric as value
      from telemetry
      where device_id = ${deviceId} and metric_key in (${inList(keys)})
        and timestamp between ${from} and ${to} and value_numeric is not null
      order by timestamp`);

    // Each value in force at the start, then its changes.
    const context = await tx.execute<Row<number | null>>(sql`
      select p.key, extract(epoch from c.at) * 1000 as at, c.value_number as value
      from device_context c join parameters p on p.id = c.parameter_id
      where c.device_id = ${deviceId} and p.key in (${inList(keys)}) and c.at <= ${to}
        and c.at >= coalesce((select max(b.at) from device_context b
          where b.device_id = c.device_id and b.parameter_id = c.parameter_id and b.at <= ${from}), c.at)
      order by c.at`);

    const before =
      rises.length > 0
        ? await tx.execute<{ key: string; value: number }>(sql`
          select k.key, last.value_numeric as value
          from (values ${sql.join(
            rises.map((key) => sql`(${key})`),
            sql`, `,
          )}) as k(key)
          cross join lateral (
            select value_numeric from telemetry
            where device_id = ${deviceId} and metric_key = k.key and timestamp < ${from}
              and value_numeric is not null
            order by timestamp desc limit 1) last`)
        : [];

    const rows = work({
      readings: readings.map((row) => ({ key: row.key, at: Number(row.at), value: Number(row.value) })),
      context: context.map((row) => ({
        key: row.key,
        at: Number(row.at),
        value: row.value === null ? null : Number(row.value),
      })),
      previous: new Map([...before].map((row) => [row.key, Number(row.value)])),
    });

    await tx.execute(sql`
      delete from telemetry where device_id = ${deviceId} and metric_key in (${inList(fields)})
        and timestamp between ${from} and ${to}`);
    for (let index = 0; index < rows.length; index += INSERT_ROWS) {
      await tx.insert(telemetry).values(
        rows.slice(index, index + INSERT_ROWS).map(({ key, at, value }) => ({
          deviceId,
          metricKey: key,
          timestamp: new Date(at),
          valueNumeric: value,
        })),
      );
    }
  });
}
