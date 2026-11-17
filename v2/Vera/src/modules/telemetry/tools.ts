import { z } from 'zod';

import { defineTool, ToolError } from '@/mcp/define-tool';
import {
  comparisonHighlights,
  describeMissing,
  describeRange,
  ensureResult,
  idInput,
  metricKeyInput,
  organisationIdInput,
  periodChange,
  periodInput,
  resolveOrganisation,
  seriesHighlights,
  timeRange,
  unitOf,
} from '@/mcp/results';

const scopeInput = {
  device_ids: z.array(z.uuid()).max(20).optional().describe('Devices to include (max 20).'),
  location_id: z.uuid().optional().describe('Include every device in this location and its sub-locations.'),
};

function scopeOf(input: { device_ids?: string[]; location_id?: string }) {
  if (!input.device_ids?.length && !input.location_id) {
    throw new ToolError(
      'invalid_input',
      'Name the devices or the location to read. Use list_devices or list_locations to find ids.',
    );
  }
  return {
    device_ids: input.device_ids ?? [],
    location_ids: input.location_id ? [input.location_id] : [],
    include_child_locations: true,
  };
}

const summaryAggregations = ['latest', 'avg', 'min', 'max', 'sum', 'count'] as const;

const queryItem = z
  .object({
    label: z
      .string()
      .trim()
      .min(1)
      .max(60)
      .describe("What this query answers, e.g. 'Line 6 max power yesterday'."),
    metric_key: metricKeyInput,
    aggregation: z.enum(summaryAggregations).default('avg'),
    device_ids: z.array(z.uuid()).max(20).optional(),
    location_ids: z.array(z.uuid()).max(10).optional().describe('Includes sub-locations.'),
    template_ids: z.array(z.uuid()).max(10).optional().describe('Every device built from these templates.'),
    whole_organisation: z
      .boolean()
      .default(false)
      .describe('Set true to read every device when no scope is given.'),
    group_by: z
      .enum(['device', 'total'])
      .default('device')
      .describe('One value per device, or a single combined value.'),
    compare_previous: z.boolean().default(false).describe('Also compute the previous equivalent period.'),
    ...periodInput,
  })
  .strict();

export const getLatestReadings = defineTool({
  name: 'get_latest_readings',
  title: 'Latest readings',
  description:
    'Current (most recent) value of one or more metrics for devices or a location, with the reading time and unit. If `metric_keys` is omitted, returns up to 10 metrics the devices record. A device with no reading is listed under `missing`; never treat that as zero.',
  input: z
    .object({
      organisation_id: organisationIdInput,
      ...scopeInput,
      metric_keys: z.array(metricKeyInput).max(10).optional(),
    })
    .strict(),
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);
    const scope = scopeOf(input);
    const keys =
      input.metric_keys ??
      (await ctx.api.metrics(ctx.delegation, organisationId, scope)).slice(0, 10).map((m) => m.key);
    if (keys.length === 0) return { readings: [], note: "These devices don't record any metrics." };
    const batch = await ctx.api.analytics(
      ctx.delegation,
      organisationId,
      keys.map((key) => ({
        id: key,
        scope,
        metric_key: key,
        aggregation: 'latest',
        mode: 'summary',
        split_by_device: true,
      })),
    );
    return {
      timezone: batch.timezone,
      metrics: batch.results.map((result) => {
        if (result.error) return { metric_key: result.id, error: result.error };
        return {
          metric_key: result.id,
          label: result.metric?.label ?? result.id,
          unit: unitOf(result.metric),
          readings: result.values
            .filter((v) => v.t !== null)
            .map((v) => ({
              device_id: v.device_id,
              device_name: v.device_name,
              value: v.value,
              at: v.t?.toISOString(),
            })),
          missing: describeMissing(result),
        };
      }),
    };
  },
});

export const getTelemetry = defineTool({
  name: 'get_telemetry',
  title: 'Telemetry history',
  description:
    'History of one metric for one device. `aggregation: raw` returns individual readings (paginated, newest first, max 31 days; pass `cursor` for the next page). Other aggregations return values per time bucket. Empty buckets are null, never zero.',
  input: z
    .object({
      organisation_id: organisationIdInput,
      device_id: idInput('Device'),
      metric_key: metricKeyInput,
      aggregation: z.enum(['raw', 'avg', 'min', 'max', 'sum', 'count']).default('avg'),
      bucket_size: z.enum(['auto', '1m', '5m', '15m', '1h', '6h', '1d', '1w']).default('auto'),
      ...periodInput,
      limit: z.number().int().min(1).max(200).default(100).describe('Raw readings per page.'),
      cursor: z.string().max(200).optional(),
    })
    .strict(),
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);
    const range = timeRange(input);

    if (input.aggregation === 'raw') {
      const page = await ctx.api.readings(ctx.delegation, organisationId, {
        deviceId: input.device_id,
        metricKey: input.metric_key,
        timeRange: range.time_range,
        from: 'time_from' in range ? range.time_from : undefined,
        to: 'time_to' in range ? range.time_to : undefined,
        limit: input.limit,
        cursor: input.cursor,
      });
      return {
        device_id: input.device_id,
        metric_key: input.metric_key,
        range: {
          from: page.range.from.toISOString(),
          to: page.range.to.toISOString(),
        },
        readings: page.readings.map((r) => ({
          at: r.timestamp.toISOString(),
          value: r.value,
        })),
        next_cursor: page.next_cursor,
      };
    }

    const batch = await ctx.api.analytics(ctx.delegation, organisationId, [
      {
        id: 'series',
        scope: { device_ids: [input.device_id] },
        metric_key: input.metric_key,
        aggregation: input.aggregation,
        mode: 'series',
        bucket_size: input.bucket_size,
        split_by_device: false,
        ...range,
      },
    ]);
    const result = ensureResult(batch.results[0]);
    const points = result.series[0]?.points ?? [];
    return {
      device_id: input.device_id,
      metric: result.metric && {
        key: result.metric.key,
        label: result.metric.label,
        unit: unitOf(result.metric),
      },
      aggregation: input.aggregation,
      range: describeRange(result),
      bucket_size: result.range.bucket_size,
      highlights: seriesHighlights(points),
      points: points.slice(-500).map((p) => ({
        at: p.t.toISOString(),
        value: p.value,
        readings: p.count,
      })),
      truncated: result.truncated || points.length > 500,
      missing: describeMissing(result),
    };
  },
});

export const compareDevices = defineTool({
  name: 'compare_devices',
  title: 'Compare devices',
  description:
    'Compares one metric across devices (or every device in a location) using one calculation over a period, e.g. average humidity per production area today. Devices without data are listed under `missing`.',
  input: z
    .object({
      organisation_id: organisationIdInput,
      ...scopeInput,
      metric_key: metricKeyInput,
      aggregation: z.enum(summaryAggregations).default('avg'),
      ...periodInput,
    })
    .strict(),
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);
    const batch = await ctx.api.analytics(ctx.delegation, organisationId, [
      {
        id: 'compare',
        scope: scopeOf(input),
        metric_key: input.metric_key,
        aggregation: input.aggregation,
        mode: 'summary',
        split_by_device: true,
        ...timeRange(input),
      },
    ]);
    const result = ensureResult(batch.results[0]);
    return {
      metric: result.metric && {
        key: result.metric.key,
        label: result.metric.label,
        unit: unitOf(result.metric),
      },
      aggregation: input.aggregation,
      range: describeRange(result),
      highlights: comparisonHighlights(result.values.filter((v) => v.count > 0)),
      // Highest first, so rankings read top-down.
      devices: [...result.values]
        .filter((v) => v.count > 0)
        .sort((a, b) => (typeof a.value === 'number' && typeof b.value === 'number' ? b.value - a.value : 0))
        .map((v) => ({
          device_id: v.device_id,
          device_name: v.device_name,
          value: v.value,
          readings: v.count,
          at: v.t?.toISOString() ?? null,
        })),
      missing: describeMissing(result),
      truncated: result.truncated,
    };
  },
});

export const getMetricSummary = defineTool({
  name: 'get_metric_summary',
  title: 'Metric summary',
  description:
    "Average, minimum, maximum and reading count of one metric over a period, across devices or a location, plus the same figures for the previous period. Use for 'what was the maximum pressure today'.",
  input: z
    .object({
      organisation_id: organisationIdInput,
      ...scopeInput,
      metric_key: metricKeyInput,
      ...periodInput,
    })
    .strict(),
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);
    const scope = scopeOf(input);
    const range = timeRange(input);
    const batch = await ctx.api.analytics(
      ctx.delegation,
      organisationId,
      (['avg', 'min', 'max', 'count'] as const).map((aggregation) => ({
        id: aggregation,
        scope,
        metric_key: input.metric_key,
        aggregation,
        mode: 'summary' as const,
        split_by_device: false,
        compare_previous: true,
        ...range,
      })),
    );
    const results = batch.results.map(ensureResult);
    const first = ensureResult(results[0]);
    const figure = (id: string) => {
      const value = results.find((r) => r.id === id)?.values[0];
      return {
        value: value?.value ?? null,
        previous_period: value?.previous ?? null,
        vs_previous_period: periodChange(value?.value, value?.previous),
      };
    };
    return {
      metric: first.metric && {
        key: first.metric.key,
        label: first.metric.label,
        unit: unitOf(first.metric),
      },
      range: describeRange(first),
      average: figure('avg'),
      minimum: figure('min'),
      maximum: figure('max'),
      readings: figure('count'),
      missing: describeMissing(first),
    };
  },
});

export const queryMetrics = defineTool({
  name: 'query_metrics',
  title: 'Query several metrics',
  description:
    "Answers multi-part questions in ONE call: up to 8 independent queries, each with its own metric, calculation, scope (devices, locations, templates or the whole organisation), period and grouping. Use it for comparisons across places or periods, several metrics at once, rankings, and 'versus yesterday' questions, instead of many separate calls. A query that fails reports its own error without failing the others. Values come with computed highlights and, when asked, the change against the previous period.",
  input: z
    .object({
      organisation_id: organisationIdInput,
      queries: z.array(queryItem).min(1).max(8),
    })
    .strict(),
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);
    const prepared = input.queries.map((q, index) => {
      const scope = {
        device_ids: q.device_ids ?? [],
        location_ids: q.location_ids ?? [],
        template_ids: q.template_ids ?? [],
        include_child_locations: true,
      };
      if (
        !scope.device_ids.length &&
        !scope.location_ids.length &&
        !scope.template_ids.length &&
        !q.whole_organisation
      ) {
        throw new ToolError(
          'invalid_input',
          `Query "${q.label}" needs devices, locations, templates or whole_organisation. Use list_devices or list_locations to find ids.`,
        );
      }
      return {
        label: q.label,
        query: {
          id: String(index),
          scope,
          metric_key: q.metric_key,
          aggregation: q.aggregation,
          mode: 'summary' as const,
          split_by_device: q.group_by === 'device',
          compare_previous: q.compare_previous,
          ...timeRange(q),
        },
      };
    });
    const batch = await ctx.api.analytics(
      ctx.delegation,
      organisationId,
      prepared.map((p) => p.query),
    );
    return {
      results: prepared.map(({ label, query }) => {
        const result = batch.results.find((r) => r.id === query.id);
        if (!result || result.error)
          return {
            label,
            error: result?.error ?? 'No result was returned.',
          };
        const rows = result.values.filter((v) => v.count > 0);
        return {
          label,
          metric: result.metric && {
            key: result.metric.key,
            label: result.metric.label,
            unit: unitOf(result.metric),
          },
          aggregation: query.aggregation,
          range: describeRange(result),
          highlights: query.split_by_device === true ? comparisonHighlights(rows) : null,
          values: [...rows]
            .sort((a, b) =>
              typeof a.value === 'number' && typeof b.value === 'number' ? b.value - a.value : 0,
            )
            .slice(0, 50)
            .map((v) => {
              const row: Record<string, unknown> = {
                device_name: v.device_name,
                value: v.value,
                readings: v.count,
                at: v.t?.toISOString() ?? null,
              };
              if (query.compare_previous) {
                row.previous_period = v.previous ?? null;
                row.vs_previous_period = periodChange(v.value, v.previous);
              }
              return row;
            }),
          missing: describeMissing(result),
          truncated: result.truncated || rows.length > 50,
        };
      }),
    };
  },
});

export const tools = [getLatestReadings, getTelemetry, compareDevices, getMetricSummary, queryMetrics];
