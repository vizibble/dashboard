import { oeeContextKeys } from '@vizibble/shared/context';
import type { Aggregation, BucketSize } from '@vizibble/shared/dashboards';
import { sql, type SQL } from 'drizzle-orm';

import type { Calendar } from '@/lib/analytics/time-range';

/** Where dashboard aggregates read telemetry from: raw readings, 15-minute rollups or counter rises. */

export function idList(ids: string[]): SQL {
  return sql`array[${sql.join(
    ids.map((id) => sql`${id}`),
    sql`, `,
  )}]::text[]`;
}

/**
 * Aggregates over partial rows from readingsSource(): s = sum, n = numeric values, c = readings,
 * mn/mx = min/max. A raw reading is a partial of one; a rollup row covers 15 minutes.
 */
export function numericAggregate(aggregation: Aggregation): SQL {
  switch (aggregation) {
    case 'avg':
      return sql`(sum(t.s) / nullif(sum(t.n), 0))::float8`;
    case 'min':
      return sql`min(t.mn)::float8`;
    case 'max':
      return sql`max(t.mx)::float8`;
    case 'sum':
      return sql`sum(t.s)::float8`;
    case 'count':
      return sql`sum(t.c)::float8`;
    // Over the rises from readingsSource(): what the running total went up by.
    case 'increase':
      return sql`sum(t.s)::float8`;
    case 'latest':
    case 'raw':
      throw new Error(`${aggregation} is not an aggregate`);
  }
}

const ROLLUP_MS = 15 * 60_000;

const ROLLUP_AGGREGATIONS = new Set<Aggregation>(['avg', 'min', 'max', 'sum', 'count']);

/** A raw reading as a partial row (see numericAggregate). */
const rawPartial = (value: SQL) =>
  sql`${value} as s, (${value} is not null)::int as n, 1 as c, ${value} as mn, ${value} as mx`;

/**
 * Whether the 15-minute rollups can serve this query exactly: chart buckets must be made of
 * whole quarter hours (15 minutes or larger, production day starting on a quarter hour).
 */
function rollupFits(aggregation: Aggregation, size?: Exclude<BucketSize, 'auto'>, calendar?: Calendar) {
  if (!ROLLUP_AGGREGATIONS.has(aggregation) || size === '1m' || size === '5m') {
    return false;
  }
  if ((size === '1d' || size === '1w') && calendar) {
    return Number(calendar.dayStart.split(':')[1] ?? 0) % 15 === 0;
  }

  return true;
}

/**
 * Counts turned into pieces. Rollups mix the counts of two periods, so a device that has one is read
 * from raw readings instead.
 */
function perUnit(ids: SQL, metricKey: string, source: SQL): SQL {
  return sql`(
    select t.device_id, t.metric_key, t.timestamp, t.s / coalesce(f.counts_per_unit, 1) as s, t.n, t.c,
      t.mn / coalesce(f.counts_per_unit, 1) as mn, t.mx / coalesce(f.counts_per_unit, 1) as mx
    from (${source}) t
    left join (${countsPerUnitPeriods(ids, metricKey)}) f
      on f.device_id = t.device_id and t.timestamp >= f.starts and t.timestamp < f.ends
  ) t`;
}

function rawRange(ids: SQL, metricKey: string, from: Date, to: Date): SQL {
  return sql`select device_id, metric_key, timestamp, ${rawPartial(sql`value_numeric`)}
    from telemetry
    where device_id = any(${ids}) and metric_key = ${metricKey}
      and timestamp >= ${from.toISOString()}::timestamptz and timestamp < ${to.toISOString()}::timestamptz`;
}

/**
 * When each device made something other than one piece per count, if `metricKey` is the counter its
 * running rule uses, whether it runs up or sends a count each time. Periods of one device never overlap. Materialized, or Postgres underestimates the
 * rows and works them out again for every reading.
 */
function countsPerUnitPeriods(ids: SQL, metricKey: string): SQL {
  return sql`with periods as materialized (
    select * from (
      select c.device_id, c.value_number as counts_per_unit, c.at as starts,
        lead(c.at, 1, 'infinity') over (partition by c.device_id order by c.at) as ends
      from device_context c
      join parameters p on p.id = c.parameter_id
        and p.organization_id is null and p.key = ${oeeContextKeys.countsPerUnit}
      join devices d on d.id = c.device_id
      join device_templates dt on dt.id = d.template_id
        and dt.run_metric_key = ${metricKey}
        and (dt.run_rule = 'changes' or dt.output_metric_key = ${metricKey})
      where c.device_id = any(${ids})
    ) changes
    where counts_per_unit not in (0, 1)
  ) select * from periods`;
}

/**
 * Where readings come from. For "change over period" each reading becomes the rise since the
 * device's previous reading (the one just before the range counts too, so the first interval is
 * whole). A drop means the counter reset, so the new value itself is the rise. The counter of a
 * running rule counts strokes or cycles, so its rises are turned into pieces, as OEE does.
 */
export function readingsSource(params: {
  deviceIds: string[];
  metricKey: string;
  aggregation: Aggregation;
  range: { from: Date; to: Date };
  size?: Exclude<BucketSize, 'auto'>;
  calendar?: Calendar;
}): SQL {
  const ids = idList(params.deviceIds);

  if (params.aggregation !== 'increase') {
    const { from, to } = params.range;

    if (!rollupFits(params.aggregation, params.size, params.calendar)) {
      return perUnit(ids, params.metricKey, rawRange(ids, params.metricKey, from, to));
    }
    // Whole quarter hours from the rollups, the partial ones at either end from raw readings.
    const headEnd = new Date(Math.min(Math.ceil(from.getTime() / ROLLUP_MS) * ROLLUP_MS, to.getTime()));

    const tailStart = new Date(Math.max(Math.floor(to.getTime() / ROLLUP_MS) * ROLLUP_MS, headEnd.getTime()));

    const divided = sql`(select device_id from (${countsPerUnitPeriods(ids, params.metricKey)}) d)`;

    return perUnit(
      ids,
      params.metricKey,
      sql`
      ${rawRange(ids, params.metricKey, from, headEnd)}
      union all
      select device_id, metric_key, bucket, sum_value, numeric_count, row_count, min_value, max_value
      from telemetry_15m
      where device_id = any(${ids}) and metric_key = ${params.metricKey}
        and bucket >= ${headEnd.toISOString()}::timestamptz and bucket < ${tailStart.toISOString()}::timestamptz
        and device_id not in ${divided}
      union all
      ${rawRange(ids, params.metricKey, headEnd, tailStart)} and device_id in ${divided}
      union all
      ${rawRange(ids, params.metricKey, tailStart, to)}`,
    );
  }

  const from = sql`${params.range.from.toISOString()}::timestamptz`;

  return sql`(
    select r.device_id, r.metric_key, r.timestamp,
      ${rawPartial(sql`(case
        when r.previous is null then null
        when r.value_numeric >= r.previous then r.value_numeric - r.previous
        else r.value_numeric
      end / coalesce(f.counts_per_unit, 1))`)}
    from (
      select x.device_id, x.metric_key, x.timestamp, x.value_numeric,
        lag(x.value_numeric) over (partition by x.device_id order by x.timestamp) as previous
      from (
        select device_id, metric_key, timestamp, value_numeric from telemetry
        where device_id = any(${ids}) and metric_key = ${params.metricKey}
          and timestamp >= ${from} and timestamp < ${params.range.to.toISOString()}::timestamptz
        union all
        select p.device_id, p.metric_key, p.timestamp, p.value_numeric
        from unnest(${ids}) as ids(id)
        cross join lateral (
          select device_id, metric_key, timestamp, value_numeric from telemetry
          where device_id = ids.id and metric_key = ${params.metricKey} and timestamp < ${from}
          order by timestamp desc limit 1
        ) p
      ) x
    ) r
    left join (${countsPerUnitPeriods(ids, params.metricKey)}) f
      on f.device_id = r.device_id and r.timestamp >= f.starts and r.timestamp < f.ends
  ) t`;
}
