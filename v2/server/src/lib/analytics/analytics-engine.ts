import type {
  AnalyticsResult,
  MetricInfo,
  MissingDevice,
  ParsedAnalyticsQuery,
  Series,
  SummaryValue,
} from '@vizibble/shared/analytics';
import { aggregationsByDataType, type MetricDataType } from '@vizibble/shared/dashboards';

import {
  isRollingRange,
  resolveBucketSize,
  resolveTimeRange,
  type Calendar,
  type ResolvedRange,
} from '@/lib/analytics/time-range';
import { ApiError } from '@/lib/core/http';
import {
  bucketedAggregateQuery,
  bucketStartsQuery,
  devicesWithDataQuery,
  findOrganisationDeviceIdsQuery,
  findOrganisationLocationIdsQuery,
  findOrganisationTemplateIdsQuery,
  latestReadingsQuery,
  rawReadingsQuery,
  resolveMetricQuery,
  resolveScopeDevicesQuery,
  summaryAggregateQuery,
  type RawValueRow,
  type ResolvedMetric,
  type ScopeDevice,
} from '@/models/analytics.models';

/**
 * The central telemetry query engine. Every dashboard widget, whatever it draws, goes
 * through `runAnalyticsQuery`: resolve scope → resolve metric → resolve time → aggregate.
 * Missing data stays null; nothing is zero-filled or interpolated.
 */

const MAX_SCOPE_DEVICES = 100;

const MAX_RAW_ROWS = 5000;

export const OFFLINE_AFTER_SECONDS = 600;

export function deviceStatus(lastSeenAt: Date | null, now: number) {
  if (!lastSeenAt) {
    return 'never';
  }

  return now - lastSeenAt.getTime() <= OFFLINE_AFTER_SECONDS * 1000 ? 'online' : 'offline';
}
const SLOW_QUERY_MS = 500;

type Scope = ParsedAnalyticsQuery['scope'];
type ResolvedScope = Awaited<ReturnType<typeof resolveScope>>;

/** Rejects ids that are not this organisation's, then expands locations to devices. */
export async function resolveScope(organisationId: string, scope: Scope) {
  const [deviceIds, locationIds, templateIds] = await Promise.all([
    findOrganisationDeviceIdsQuery(organisationId, scope.device_ids),
    findOrganisationLocationIdsQuery(organisationId, scope.location_ids),
    findOrganisationTemplateIdsQuery(organisationId, scope.template_ids),
  ]);

  if (deviceIds.length !== new Set(scope.device_ids).size) {
    throw new ApiError(400, 'One or more machines were not found');
  }
  if (locationIds.length !== new Set(scope.location_ids).size) {
    throw new ApiError(400, 'One or more locations were not found');
  }
  if (templateIds.length !== new Set(scope.template_ids).size) {
    throw new ApiError(400, 'One or more templates were not found');
  }

  return resolveScopeDevicesQuery(
    organisationId,
    {
      deviceIds,
      locationIds,
      templateIds,
      includeChildLocations: scope.include_child_locations,
    },
    MAX_SCOPE_DEVICES,
  );
}

function numericFamily(dataType: string) {
  return dataType === 'number' || dataType === 'integer';
}

/**
 * Picks one definition for the metric across devices on different templates. Devices whose parameter has an incompatible type are reported, not mixed in.
 */
function pickMetric(
  devices: ScopeDevice[],
  resolved: ResolvedMetric[],
): {
  metric: MetricInfo | null;
  deviceIds: string[];
  missing: MissingDevice[];
} {
  const byDevice = new Map(resolved.map((row) => [row.deviceId, row]));

  const missing: MissingDevice[] = [];

  const family = (row: ResolvedMetric) => (numericFamily(row.dataType) ? 'numeric' : row.dataType);

  // Prefer the type most devices use.
  const votes = new Map<string, number>();

  for (const row of resolved) {
    votes.set(family(row), (votes.get(family(row)) ?? 0) + 1);
  }
  const winner = [...votes.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];

  const deviceIds: string[] = [];

  let reference: ResolvedMetric | undefined;

  let anyNumber = false;

  for (const device of devices) {
    const row = byDevice.get(device.id);

    if (!row) {
      missing.push({
        device_id: device.id,
        device_name: device.name,
        reason: 'metric_not_in_template',
      });
      continue;
    }
    if (family(row) !== winner) {
      missing.push({
        device_id: device.id,
        device_name: device.name,
        reason: 'incompatible_type',
      });
      continue;
    }
    deviceIds.push(device.id);
    if (row.dataType === 'number') {
      anyNumber = true;
    }
    reference ??= row;
  }

  if (!reference) {
    return { metric: null, deviceIds, missing };
  }
  const dataType = (
    anyNumber && numericFamily(reference.dataType) ? 'number' : reference.dataType
  ) as MetricDataType;

  return {
    metric: {
      key: reference.key,
      label: reference.label,
      unit: reference.unit,
      symbol: reference.symbol,
      data_type: dataType,
      is_counter: reference.isCounter,
    },
    deviceIds,
    missing,
  };
}

function readValue(row: RawValueRow): number | string | boolean | null {
  if (row.value_numeric !== null) {
    return Number(row.value_numeric);
  }
  if (row.value_text !== null) {
    return row.value_text;
  }

  return row.value_boolean;
}

function emptyResult(
  query: ParsedAnalyticsQuery,
  timezone: string,
  range: ResolvedRange | null,
): AnalyticsResult {
  const now = new Date();

  return {
    id: query.id,
    error: null,
    metric: null,
    range: {
      from: range?.from ?? now,
      to: range?.to ?? now,
      timezone,
      bucket_size: null,
    },
    series: [],
    values: [],
    missing: [],
    truncated: false,
    duration_ms: 0,
  };
}

async function runAnalyticsQuery(
  calendar: Calendar,
  query: ParsedAnalyticsQuery,
  resolvedScope?: Promise<ResolvedScope>,
  now?: Date,
): Promise<AnalyticsResult> {
  const started = performance.now();

  let range = await resolveTimeRange(calendar, query.time_range, query.time_from, query.time_to, now);

  const result = emptyResult(query, calendar.timezone, range);

  const scope = await (resolvedScope ?? resolveScope(calendar.organisationId, query.scope));

  result.truncated = scope.truncated;
  const names = new Map(scope.devices.map((device) => [device.id, device.name]));

  const picked = pickMetric(
    scope.devices,
    await resolveMetricQuery(
      scope.devices.map((device) => device.id),
      query.metric_key,
    ),
  );

  result.metric = picked.metric;
  result.missing = picked.missing;
  if (!picked.metric || picked.deviceIds.length === 0) {
    return finish(result, started, query);
  }

  const supported = aggregationsByDataType[picked.metric.data_type];

  if (!supported.includes(query.aggregation)) {
    throw new ApiError(400, `"${picked.metric.label}" can't be calculated as ${query.aggregation}`);
  }

  if (query.aggregation === 'increase' && !picked.metric.is_counter) {
    throw new ApiError(
      400,
      `"${picked.metric.label}" isn't a running total, so it has no change over a period`,
    );
  }
  // A running total keeps growing, so adding or averaging its readings means nothing.
  if (picked.metric.is_counter && (query.aggregation === 'sum' || query.aggregation === 'avg')) {
    throw new ApiError(400, `"${picked.metric.label}" is a running total. Use "Change over period" instead.`);
  }

  const deviceIds = picked.deviceIds;

  if (query.aggregation === 'raw' && query.mode === 'summary') {
    throw new ApiError(400, 'Raw readings can only be shown over time');
  }

  const latestOnly = query.aggregation === 'latest';

  // Independent of the main query, so it runs alongside it.
  const withDataPending = latestOnly ? null : devicesWithDataQuery(deviceIds, query.metric_key, range);

  withDataPending?.catch(() => undefined);

  if (latestOnly) {
    result.values = await latestValues(deviceIds, query, range, names, result);
  } else if (query.aggregation === 'raw') {
    const rows = await rawReadingsQuery({
      deviceIds,
      metricKey: query.metric_key,
      range,
      limit: MAX_RAW_ROWS,
    });

    if (rows.length > MAX_RAW_ROWS) {
      result.truncated = true;
    }
    // Rows arrive newest first, so a capped result keeps the most recent readings; series run oldest first.
    result.series = rawSeries(rows.slice(0, MAX_RAW_ROWS).reverse(), deviceIds, names);
  } else if (query.mode === 'summary') {
    result.values = await summaryValues(deviceIds, query, range, names);
  } else {
    const size = resolveBucketSize(query.bucket_size, range);

    result.range.bucket_size = size;
    const starts = await bucketStartsQuery(size, range, calendar);

    // "Last 24 hours" at 14:37 with hourly bars would start mid-hour, so the first bar would hold
    // 23 minutes and look low. Start at the first whole interval instead.
    const first = starts[0];

    if (isRollingRange(query.time_range) && first && first < range.from) {
      range = { ...range, from: first };
      result.range.from = first;
    }
    const [rows] = await Promise.all([
      bucketedAggregateQuery({
        deviceIds,
        metricKey: query.metric_key,
        aggregation: query.aggregation,
        size,
        range,
        calendar,
        splitByDevice: query.split_by_device,
      }),
    ]);

    result.series = bucketedSeries(starts, rows, query.split_by_device ? deviceIds : [null], names);
  }

  // Devices that have the parameter but sent nothing in the range.
  if (withDataPending) {
    const withData = await withDataPending;

    for (const id of deviceIds) {
      if (!withData.has(id)) {
        result.missing.push({
          device_id: id,
          device_name: names.get(id) ?? '',
          reason: 'no_data',
        });
      }
    }
  }

  return finish(result, started, query);
}

function finish(result: AnalyticsResult, started: number, query: ParsedAnalyticsQuery) {
  result.duration_ms = Math.round(performance.now() - started);
  if (result.duration_ms > SLOW_QUERY_MS) {
    console.warn(
      `[analytics] slow query ${result.duration_ms}ms`,
      JSON.stringify({
        metric: query.metric_key,
        aggregation: query.aggregation,
        mode: query.mode,
        range: query.time_range,
        devices: result.series.length || result.values.length,
      }),
    );
  }

  return result;
}

async function latestValues(
  deviceIds: string[],
  query: ParsedAnalyticsQuery,
  range: { from: Date; to: Date },
  names: Map<string, string>,
  result: AnalyticsResult,
): Promise<SummaryValue[]> {
  const [rows, latitudes, longitudes] = await Promise.all([
    // The value must fall in the chosen period; a position may be older (where it was last seen).
    latestReadingsQuery(deviceIds, query.metric_key, range.to, range.from),
    query.latitude_metric
      ? latestReadingsQuery(deviceIds, query.latitude_metric, range.to)
      : Promise.resolve([]),
    query.longitude_metric
      ? latestReadingsQuery(deviceIds, query.longitude_metric, range.to)
      : Promise.resolve([]),
  ]);

  const numberOf = (list: RawValueRow[]) =>
    new Map(
      list.map((row) => {
        const value = readValue(row);

        return [row.device_id, typeof value === 'number' ? value : null];
      }),
    );

  const lat = numberOf(latitudes);

  const lon = numberOf(longitudes);

  const byDevice = new Map(rows.map((row) => [row.device_id, row]));

  const values: SummaryValue[] = deviceIds.map((id) => {
    const row = byDevice.get(id);

    if (!row) {
      result.missing.push({
        device_id: id,
        device_name: names.get(id) ?? '',
        reason: 'no_data',
      });
    }

    const entry: SummaryValue = {
      device_id: id,
      device_name: names.get(id) ?? null,
      value: row ? readValue(row) : null,
      t: row ? new Date(row.t) : null,
      count: row ? 1 : 0,
    };

    if (query.latitude_metric) {
      entry.latitude = lat.get(id) ?? null;
      entry.longitude = lon.get(id) ?? null;
    }

    return entry;
  });

  if (query.split_by_device) {
    return values;
  }
  // Overall latest = the newest reading across all devices.
  const newest = values
    .flatMap((value) => (value.t ? [{ value, time: value.t.getTime() }] : []))
    .sort((a, b) => b.time - a.time)[0]?.value;

  return newest ? [newest] : [];
}

async function summaryValues(
  deviceIds: string[],
  query: ParsedAnalyticsQuery,
  range: ResolvedRange,
  names: Map<string, string>,
): Promise<SummaryValue[]> {
  const base = {
    deviceIds,
    metricKey: query.metric_key,
    aggregation: query.aggregation,
    splitByDevice: query.split_by_device,
  };

  const [current, previous] = await Promise.all([
    summaryAggregateQuery({ ...base, range }),
    query.compare_previous
      ? summaryAggregateQuery({
          ...base,
          range: { from: range.previousFrom, to: range.previousTo },
        })
      : Promise.resolve(null),
  ]);

  const previousBy = new Map((previous ?? []).map((row) => [row.device_id, row]));

  const keys: (string | null)[] = query.split_by_device ? deviceIds : [null];

  const currentBy = new Map(current.map((row) => [row.device_id, row]));

  return keys.map((key) => {
    const row = currentBy.get(key);

    const before = previousBy.get(key);

    // count over an empty range is a real 0; every other aggregate is null.
    const empty = query.aggregation === 'count' ? 0 : null;

    const entry: SummaryValue = {
      device_id: key,
      device_name: key ? (names.get(key) ?? null) : null,
      value: row && row.count > 0 ? row.value : empty,
      t: null,
      count: row?.count ?? 0,
    };

    if (query.compare_previous) {
      entry.previous = before && before.count > 0 ? before.value : empty;
    }

    return entry;
  });
}

function rawSeries(rows: RawValueRow[], deviceIds: string[], names: Map<string, string>): Series[] {
  const byDevice = new Map<string, Series>(
    deviceIds.map((id) => [id, { device_id: id, device_name: names.get(id) ?? null, points: [] }]),
  );

  for (const row of rows) {
    byDevice.get(row.device_id)?.points.push({
      t: new Date(row.t),
      value: readValue(row),
      count: 1,
    });
  }

  return [...byDevice.values()];
}

function bucketedSeries(
  starts: Date[],
  rows: {
    device_id: string | null;
    bucket: number;
    value: number | null;
    count: number;
  }[],
  keys: (string | null)[],
  names: Map<string, string>,
): Series[] {
  const byKey = new Map<string | null, Map<number, (typeof rows)[number]>>();

  for (const row of rows) {
    const buckets = byKey.get(row.device_id) ?? new Map<number, (typeof rows)[number]>();

    buckets.set(row.bucket, row);
    byKey.set(row.device_id, buckets);
  }

  return keys.map((key) => {
    const buckets = byKey.get(key);

    return {
      device_id: key,
      device_name: key ? (names.get(key) ?? null) : null,
      // width_bucket is 1-based. Empty buckets stay null so charts show the gap.
      points: starts.map((t, index) => {
        const row = buckets?.get(index + 1);

        return {
          t,
          value: row && row.count > 0 ? row.value : null,
          count: row?.count ?? 0,
        };
      }),
    };
  });
}

function normaliseScope(scope: ParsedAnalyticsQuery['scope']) {
  return {
    ...scope,
    device_ids: [...scope.device_ids].sort(),
    location_ids: [...scope.location_ids].sort(),
    template_ids: [...scope.template_ids].sort(),
  };
}

/** Widget queries one batch runs at a time, so a large dashboard can't take the whole analytics pool. */
const BATCH_CONCURRENCY = 4;

/** Runs tasks with at most `limit` in flight. Results resolve individually, in any order. */
function limiter(limit: number) {
  let active = 0;

  const waiting: (() => void)[] = [];

  return async function run<T>(task: () => Promise<T>): Promise<T> {
    if (active >= limit) {
      await new Promise<void>((resolve) => waiting.push(resolve));
    }
    active += 1;
    try {
      return await task();
    } finally {
      active -= 1;
      waiting.shift()?.();
    }
  };
}

/** Identical widget queries (same everything but `id`) run once per batch. */
function signature({ id: _id, ...rest }: ParsedAnalyticsQuery) {
  return JSON.stringify({ ...rest, scope: normaliseScope(rest.scope) });
}

/**
 * Runs a dashboard's queries together. Identical queries run once and shared scopes resolve
 * once; a failing query becomes that widget's error result and never fails the batch.
 */
export function runAnalyticsBatch(
  calendar: Calendar,
  queries: ParsedAnalyticsQuery[],
): Promise<AnalyticsResult[]> {
  const { organisationId, timezone } = calendar;

  // Widgets sharing a scope but not a metric still resolve that scope only once.
  const scopes = new Map<string, Promise<ResolvedScope>>();

  function scopeFor(query: ParsedAnalyticsQuery) {
    const key = JSON.stringify(normaliseScope(query.scope));

    let pending = scopes.get(key);

    if (!pending) {
      pending = resolveScope(organisationId, query.scope);
      scopes.set(key, pending);
    }

    return pending;
  }

  const unique = new Map<string, Promise<AnalyticsResult>>();

  const limit = limiter(BATCH_CONCURRENCY);

  const now = new Date();

  return Promise.all(
    queries.map(async (query) => {
      const key = signature(query);

      let pending = unique.get(key);

      if (!pending) {
        pending = limit(() => runAnalyticsQuery(calendar, query, scopeFor(query), now));
        unique.set(key, pending);
      }
      try {
        return { ...(await pending), id: query.id };
      } catch (error) {
        // One widget error must never abort the whole dashboard batch, even on 500.
        const now = new Date();

        return {
          id: query.id,
          error: error instanceof ApiError ? error.message : 'An unexpected error occurred.',
          metric: null,
          range: { from: now, to: now, timezone, bucket_size: null },
          series: [],
          values: [],
          missing: [],
          truncated: false,
          duration_ms: 0,
        } satisfies AnalyticsResult;
      }
    }),
  );
}
