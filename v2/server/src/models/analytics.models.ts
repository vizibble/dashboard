import type { Aggregation, BucketSize } from '@vizibble/shared/dashboards';
import { sql, type SQL } from 'drizzle-orm';

import { analyticsDb as db } from '@/db/client';
import { idList, numericAggregate, readingsSource } from '@/lib/analytics/readings-source';
import { BUCKET_INTERVAL, type Calendar } from '@/lib/analytics/time-range';

/**
 * Read-only telemetry queries for dashboards. Everything here takes already-validated,
 * organisation-checked device ids; tenant checks live in `resolveScopeDevicesQuery`.
 * All aggregation runs in PostgreSQL; only bucketed or capped rows reach JavaScript.
 */

export type ScopeDevice = {
  id: string;
  name: string;
  locationId: string | null;
  templateName: string;
  lastSeenAt: Date | null;
  offAfterMinutes: number;
};

export type ResolvedMetric = {
  deviceId: string;
  key: string;
  label: string;
  unit: string | null;
  symbol: string | null;
  dataType: string;
  isCounter: boolean;
  addsUp: boolean;
};

export type RawValueRow = {
  device_id: string;
  t: Date;
  value_numeric: number | null;
  value_text: string | null;
  value_boolean: boolean | null;
};

/**
 * Ids from the request that are this organisation's devices. Deleted ones pass, so a widget that
 * once picked them keeps working; the scope query leaves them out.
 */
export async function findOrganisationDeviceIdsQuery(organisationId: string, ids: string[]) {
  if (ids.length === 0) {
    return [];
  }
  const rows = await db.execute<{ id: string }>(sql`
    select id from devices
    where organization_id = ${organisationId}
      and id = any(${idList(ids)})`);

  return rows.map((row) => row.id);
}

export async function findOrganisationTemplateIdsQuery(organisationId: string, ids: string[]) {
  if (ids.length === 0) {
    return [];
  }
  const rows = await db.execute<{ id: string }>(sql`
    select id from device_templates
    where organization_id = ${organisationId}
      and deleted_at is null
      and id = any(${idList(ids)})`);

  return rows.map((row) => row.id);
}

export async function findOrganisationLocationIdsQuery(organisationId: string, ids: string[]) {
  if (ids.length === 0) {
    return [];
  }
  const rows = await db.execute<{ id: string }>(sql`
    select id from locations
    where organization_id = ${organisationId} and id = any(${idList(ids)})`);

  return rows.map((row) => row.id);
}

/**
 * Live devices selected by explicit ids, locations (optionally with every descendant
 * location) and/or templates (any version). Nothing selected means the whole organisation.
 */
export async function resolveScopeDevicesQuery(
  organisationId: string,
  scope: {
    deviceIds: string[];
    locationIds: string[];
    templateIds: string[];
    includeChildLocations: boolean;
  },
  limit: number,
) {
  const everything =
    scope.deviceIds.length === 0 && scope.locationIds.length === 0 && scope.templateIds.length === 0;

  let locationFilter = sql`false`;

  if (scope.locationIds.length > 0 && scope.includeChildLocations) {
    locationFilter = sql`d.location_id in (
            with recursive tree as (
              select id from locations
              where organization_id = ${organisationId} and id = any(${idList(scope.locationIds)})
              union
              select l.id from locations l join tree on l.parent_id = tree.id
              where l.organization_id = ${organisationId}
            )
            select id from tree)`;
  } else if (scope.locationIds.length > 0) {
    locationFilter = sql`d.location_id = any(${idList(scope.locationIds)})`;
  }

  const deviceFilter =
    scope.deviceIds.length === 0 ? sql`false` : sql`d.id = any(${idList(scope.deviceIds)})`;

  const templateFilter =
    scope.templateIds.length === 0 ? sql`false` : sql`d.template_id = any(${idList(scope.templateIds)})`;

  const rows = await db.execute<{
    id: string;
    name: string;
    location_id: string | null;
    template_name: string;
    last_seen_at: string | null;
    off_after_minutes: number;
  }>(sql`
    select d.id, d.name, d.location_id, dt.name as template_name, d.last_seen_at, dt.off_after_minutes
    from devices d
    join device_templates dt on dt.id = d.template_id
    where d.organization_id = ${organisationId}
      and d.deleted_at is null
      and (${everything ? sql`true` : sql`${deviceFilter} or ${locationFilter} or ${templateFilter}`})
    order by d.name, d.id
    limit ${limit + 1}`);

  const devices: ScopeDevice[] = rows.slice(0, limit).map((row) => ({
    id: row.id,
    name: row.name,
    locationId: row.location_id,
    templateName: row.template_name,
    lastSeenAt: row.last_seen_at ? new Date(row.last_seen_at) : null,
    offAfterMinutes: row.off_after_minutes,
  }));

  return { devices, truncated: rows.length > limit };
}

/** The reading parameter each device's template has for `metricKey`. */
export async function resolveMetricQuery(deviceIds: string[], metricKey: string): Promise<ResolvedMetric[]> {
  if (deviceIds.length === 0) {
    return [];
  }
  const rows = await db.execute<{
    device_id: string;
    key: string;
    label: string;
    unit: string | null;
    symbol: string | null;
    data_type: string;
    is_counter: boolean;
    adds_up: boolean;
  }>(sql`
    select d.id as device_id, p.key, p.label, p.unit, p.symbol, p.data_type, p.kind = 'counter' as is_counter, p.adds_up
    from devices d
    join template_parameters tp on tp.template_id = d.template_id
    join parameters p on p.id = tp.parameter_id and p.key = ${metricKey} and p.kind in ('reading', 'counter', 'calculated')
    where d.id = any(${idList(deviceIds)})`);

  return rows.map((row) => ({
    deviceId: row.device_id,
    key: row.key,
    label: row.label,
    unit: row.unit,
    symbol: row.symbol,
    dataType: row.data_type,
    isCounter: row.is_counter,
    addsUp: row.adds_up,
  }));
}

/** Parameters available on the current configuration of the given devices. */
export async function discoverMetricsQuery(deviceIds: string[]) {
  if (deviceIds.length === 0) {
    return [];
  }

  return db.execute<{
    key: string;
    label: string;
    unit: string | null;
    symbol: string | null;
    data_type: string;
    is_counter: boolean;
    adds_up: boolean;
    device_count: number;
  }>(sql`
    select md.key,
      bool_or(md.kind = 'counter') as is_counter,
      bool_or(md.adds_up) as adds_up,
      mode() within group (order by md.label) as label,
      mode() within group (order by md.unit) as unit,
      mode() within group (order by md.symbol) as symbol,
      mode() within group (order by md.data_type) as data_type,
      count(distinct d.id)::int as device_count
    from devices d
    join template_parameters tp on tp.template_id = d.template_id
    join parameters md on md.id = tp.parameter_id and md.kind in ('reading', 'counter', 'calculated')
    where d.id = any(${idList(deviceIds)})
    group by md.key
    order by label, md.key`);
}

function bucketStart(size: Exclude<BucketSize, 'auto'>, from: Date, calendar: Calendar): SQL {
  const { timezone } = calendar;

  const fromSql = sql`${from.toISOString()}::timestamptz`;

  // Day and week buckets start at the production-day start (e.g. 06:00), in local time.
  if (size === '1d' || size === '1w') {
    const unit = size === '1d' ? 'day' : 'week';

    const offset = sql`${calendar.dayStart}::interval`;

    return sql`((date_trunc(${unit}, (${fromSql} at time zone ${timezone}) - ${offset}) + ${offset}) at time zone ${timezone})`;
  }

  // Sub-day buckets align to local wall-clock time (matters for +05:30 style zones).
  return sql`(date_bin(${BUCKET_INTERVAL[size]}::interval, ${fromSql} at time zone ${timezone}, timestamp '2000-01-03') at time zone ${timezone})`;
}

/** Bucket boundaries, generated in the organisation timezone so day buckets follow DST. */
function bucketSeries(
  size: Exclude<BucketSize, 'auto'>,
  range: { from: Date; to: Date },
  calendar: Calendar,
): SQL {
  return sql`generate_series(
    ${bucketStart(size, range.from, calendar)},
    ${range.to.toISOString()}::timestamptz - interval '1 microsecond',
    ${BUCKET_INTERVAL[size]}::interval,
    ${calendar.timezone})`;
}

export async function bucketStartsQuery(
  size: Exclude<BucketSize, 'auto'>,
  range: { from: Date; to: Date },
  calendar: Calendar,
) {
  const rows = await db.execute<{ s: string }>(
    sql`select s from ${bucketSeries(size, range, calendar)} as s order by s`,
  );

  return rows.map((row) => new Date(row.s));
}

/** One row per (device, bucket) that has readings. Buckets without readings are absent. */
export async function bucketedAggregateQuery(params: {
  deviceIds: string[];
  metricKey: string;
  aggregation: Aggregation;
  size: Exclude<BucketSize, 'auto'>;
  range: { from: Date; to: Date };
  calendar: Calendar;
  splitByDevice: boolean;
}) {
  // A combined average is the mean of each device's average, so a device that reports more
  // often doesn't outweigh the rest.
  const perDeviceFirst = !params.splitByDevice && params.aggregation === 'avg';

  const deviceColumn = params.splitByDevice || perDeviceFirst ? sql`t.device_id` : sql`null`;

  const inner = sql`
    with buckets as (
      select array_agg(s order by s) as starts
      from ${bucketSeries(params.size, params.range, params.calendar)} as s
    )
    select ${deviceColumn} as device_id,
      width_bucket(t.timestamp, buckets.starts) as bucket,
      ${numericAggregate(params.aggregation)} as value,
      sum(t.c)::int as count
    from ${readingsSource(params)} cross join buckets
    where t.device_id = any(${idList(params.deviceIds)})
      and t.metric_key = ${params.metricKey}
      and t.timestamp >= ${params.range.from.toISOString()}::timestamptz
      and t.timestamp < ${params.range.to.toISOString()}::timestamptz
    group by 1, 2`;

  return db.execute<{
    device_id: string | null;
    bucket: number;
    value: number | null;
    count: number;
  }>(
    perDeviceFirst
      ? sql`select null as device_id, bucket, avg(value)::float8 as value, sum(count)::int as count
          from (${inner}) d group by bucket order by bucket`
      : sql`${inner} order by 1, 2`,
  );
}

/** One aggregate per device (or overall) across the whole range. */
export async function summaryAggregateQuery(params: {
  deviceIds: string[];
  metricKey: string;
  aggregation: Aggregation;
  range: { from: Date; to: Date };
  splitByDevice: boolean;
}) {
  // Same rule as the bucketed query: a combined average weighs each device equally.
  const perDeviceFirst = !params.splitByDevice && params.aggregation === 'avg';

  const deviceColumn = params.splitByDevice || perDeviceFirst ? sql`t.device_id` : sql`null`;

  const inner = sql`
    select ${deviceColumn} as device_id,
      ${numericAggregate(params.aggregation)} as value,
      sum(t.c)::int as count
    from ${readingsSource(params)}
    where t.device_id = any(${idList(params.deviceIds)})
      and t.metric_key = ${params.metricKey}
      and t.timestamp >= ${params.range.from.toISOString()}::timestamptz
      and t.timestamp < ${params.range.to.toISOString()}::timestamptz
    group by 1`;

  return db.execute<{
    device_id: string | null;
    value: number | null;
    count: number;
  }>(
    perDeviceFirst
      ? sql`select null as device_id, avg(value)::float8 as value, sum(count)::int as count from (${inner}) d having count(*) > 0`
      : inner,
  );
}

/** Newest reading per device at or before `to` (and not before `from`). One index probe per device. */
export async function latestReadingsQuery(deviceIds: string[], metricKey: string, to: Date, from?: Date) {
  if (deviceIds.length === 0) {
    return [];
  }

  return db.execute<RawValueRow>(sql`
    select ids.id as device_id, r.timestamp as t, r.value_numeric, r.value_text, r.value_boolean
    from unnest(${idList(deviceIds)}) as ids(id)
    cross join lateral (
      select t.timestamp, t.value_numeric, t.value_text, t.value_boolean
      from telemetry t
      where t.device_id = ids.id
        and t.metric_key = ${metricKey}
        and t.timestamp <= ${to.toISOString()}::timestamptz
        ${from ? sql`and t.timestamp >= ${from.toISOString()}::timestamptz` : sql``}
      order by t.timestamp desc
      limit 1
    ) r`);
}

/**
 * The newest readings in the range, newest first, capped at `limit` + 1 so callers can flag
 * truncation. Each device is read through its own primary-key index scan, newest first, so
 * a long range costs at most `limit` + 1 rows per device instead of sorting every reading.
 */
export async function rawReadingsQuery(params: {
  deviceIds: string[];
  metricKey: string;
  range: { from: Date; to: Date };
  limit: number;
}) {
  if (params.deviceIds.length === 0) {
    return [];
  }

  return db.execute<RawValueRow>(sql`
    select ids.id as device_id, r.timestamp as t, r.value_numeric, r.value_text, r.value_boolean
    from unnest(${idList(params.deviceIds)}) as ids(id)
    cross join lateral (
      select t.timestamp, t.value_numeric, t.value_text, t.value_boolean
      from telemetry t
      where t.device_id = ids.id
        and t.metric_key = ${params.metricKey}
        and t.timestamp >= ${params.range.from.toISOString()}::timestamptz
        and t.timestamp < ${params.range.to.toISOString()}::timestamptz
      order by t.timestamp desc
      limit ${params.limit + 1}
    ) r
    order by r.timestamp desc, ids.id
    limit ${params.limit + 1}`);
}

/** Readings of which devices exist in the range, for telling "no data" from real values. */
export async function devicesWithDataQuery(
  deviceIds: string[],
  metricKey: string,
  range: { from: Date; to: Date },
) {
  if (deviceIds.length === 0) {
    return new Set<string>();
  }
  const rows = await db.execute<{ device_id: string }>(sql`
    select ids.id as device_id
    from unnest(${idList(deviceIds)}) as ids(id)
    where exists (
      select 1 from telemetry t
      where t.device_id = ids.id
        and t.metric_key = ${metricKey}
        and t.timestamp >= ${range.from.toISOString()}::timestamptz
        and t.timestamp < ${range.to.toISOString()}::timestamptz
    )`);

  return new Set(rows.map((row) => row.device_id));
}
