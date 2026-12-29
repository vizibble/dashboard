import { z } from 'zod';

import { correlation, findUnusual, strengthOf } from '@/mcp/core/analysis';
import { mean, round, sum } from '@/mcp/core/math';
import { BUCKET_MINUTES, bucketsOf } from '@/mcp/modules/analytics/series';
import { defineTool, ToolError } from '@/mcp/server/define-tool';
import {
  describeRange,
  metricKeyInput,
  organisationIdInput,
  periodInput,
  resolveOrganisation,
  scopeInput,
  scopeOf,
  timeRange,
} from '@/mcp/server/results';

const MAX_FINDINGS_PER_SERIES = 5;

const MAX_METRICS = 5;

const meaning = {
  high: 'far above usual',
  low: 'far below usual',
  level_change: 'settled at a different level by the end of the period',
  stuck: 'exactly the same value for a long time; check the sensor',
  gap: 'no readings',
} as const;

export const findUnusualTool = defineTool({
  name: 'find_unusual',
  title: 'Find unusual readings',
  description:
    "Finds what stands out in any numeric metrics of any devices: values far above or below usual, a changed level, stuck sensors and silences, each with its time. Use for 'anything abnormal', 'when did it start' or 'what changed'. Compared with the same device's own usual in the period, so use 7d or more to judge one day. It says what happened, not why; compare with set limits using time_in_state.",
  input: z
    .object({
      organisation_id: organisationIdInput,
      ...scopeInput,
      metric_keys: z
        .array(metricKeyInput)
        .min(1)
        .max(MAX_METRICS)
        .optional()
        .describe(`Omit to check the first ${MAX_METRICS} numeric metrics.`),
      bucket_size: z.enum(['auto', '1m', '5m', '15m', '1h', '6h', '1d']).default('auto'),
      ...periodInput,
    })
    .strict(),
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    const scope = scopeOf(input);

    let keys = input.metric_keys;

    let notChecked: string[] = [];

    if (!keys) {
      const numeric = (await ctx.api.metrics(ctx.delegation, organisationId, scope))
        .filter((m) => m.data_type === 'number' || m.data_type === 'integer')
        .map((m) => m.key);

      keys = numeric.slice(0, MAX_METRICS);
      notChecked = numeric.slice(MAX_METRICS);
    }
    if (keys.length === 0) {
      return { findings: [], note: 'These devices record no numeric metrics.' };
    }
    const series = await bucketsOf(ctx, organisationId, {
      scope,
      metric_keys: keys,
      bucket_size: input.bucket_size,
      range: timeRange(input),
    });

    let hidden = 0;

    const tooLittle: string[] = [];

    const findings = series.flatMap(({ metric, bucketSize, devices, key }) =>
      devices.flatMap((device) => {
        const found = findUnusual(device.buckets, BUCKET_MINUTES[bucketSize] * 60_000);

        if (device.buckets.filter((b) => b.value !== null).length < 12) {
          tooLittle.push(`${device.name ?? 'device'}: ${key}`);
        }
        hidden += Math.max(0, found.length - MAX_FINDINGS_PER_SERIES);

        return found.slice(0, MAX_FINDINGS_PER_SERIES).map((f) => ({
          device_id: device.id,
          device_name: device.name,
          metric: metric?.label ?? key,
          unit: metric?.unit ?? null,
          what: f.kind,
          meaning: meaning[f.kind],
          from: f.from.toISOString(),
          to: f.to.toISOString(),
          value: f.value,
          usual: f.usual,
          severity: f.severity,
        }));
      }),
    );

    const first = series[0];

    return {
      range: first && describeRange(first.result),
      checked: series.map(({ key, bucketSize, isCounter, devices }) => ({
        metric_key: key,
        bucket_size: bucketSize,
        rise_per_bucket: isCounter || undefined,
        devices: devices.length,
      })),
      metrics_not_checked: notChecked.length > 0 ? notChecked : undefined,
      too_little_data: tooLittle.length > 0 ? tooLittle : undefined,
      findings,
      more_findings_not_shown: hidden || undefined,
      truncated: series.some(({ result }) => result.truncated),
    };
  },
});

const MIN_PAIRS = 8;

export const relateMetrics = defineTool({
  name: 'relate_metrics',
  title: 'Relate two metrics',
  description:
    'Relates any two numeric metrics, per device: how closely they move together (correlation), and x divided by y over the period (energy per piece, litres per hour, power per tonne). A running total counts by its rise, anything else by its average; `ratio_basis` says which. Moving together never proves a cause. Set y_device_id when y is recorded by another device, such as a separate meter.',
  input: z
    .object({
      organisation_id: organisationIdInput,
      device_ids: z.array(z.uuid()).min(1).max(20),
      x_metric_key: metricKeyInput,
      y_metric_key: metricKeyInput,
      y_device_id: z.uuid().optional(),
      bucket_size: z.enum(['auto', '1m', '5m', '15m', '1h', '6h', '1d']).default('auto'),
      ...periodInput,
    })
    .strict(),
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    const request = { bucket_size: input.bucket_size, range: timeRange(input) };

    const [[x], [y]] = await Promise.all([
      bucketsOf(ctx, organisationId, {
        ...request,
        scope: { device_ids: input.device_ids },
        metric_keys: [input.x_metric_key],
      }),
      bucketsOf(ctx, organisationId, {
        ...request,
        scope: { device_ids: input.y_device_id ? [input.y_device_id] : input.device_ids },
        metric_keys: [input.y_metric_key],
      }),
    ]);

    if (!x || !y) {
      throw new ToolError('internal', 'No result was returned.');
    }

    const devices = x.devices.map((device) => {
      const other = y.devices.find((d) => d.id === (input.y_device_id ?? device.id));

      const yAt = new Map(other?.buckets.map((b) => [b.t.getTime(), b.value]));

      // Only times when both have readings, so a gap in one never skews the other.
      const pairs = device.buckets.flatMap((b) => {
        const value = yAt.get(b.t.getTime());

        return b.value === null || value === null || value === undefined ? [] : [{ x: b.value, y: value }];
      });

      const measure = (values: number[], isCounter: boolean) =>
        isCounter ? sum(values) : (mean(values) ?? 0);

      const xValue = measure(
        pairs.map((p) => p.x),
        x.isCounter,
      );

      const yValue = measure(
        pairs.map((p) => p.y),
        y.isCounter,
      );

      const related = pairs.length >= MIN_PAIRS ? correlation(pairs) : null;

      return {
        device_id: device.id,
        device_name: device.name,
        buckets_with_both: pairs.length,
        x: pairs.length > 0 ? round(xValue) : null,
        y: pairs.length > 0 ? round(yValue) : null,
        x_per_y: pairs.length > 0 && yValue > 0 ? round(xValue / yValue, 4) : null,
        correlation: related && round(related.r, 2),
        in_words: related ? strengthOf(related.r) : 'not enough varying data to tell',
      };
    });

    const basis = (isCounter: boolean) => (isCounter ? 'total rise' : 'average');

    return {
      range: describeRange(x.result),
      bucket_size: x.bucketSize,
      x: x.metric,
      y: y.metric,
      ratio_basis: `${basis(x.isCounter)} of x ÷ ${basis(y.isCounter)} of y, over buckets where both have readings`,
      devices: devices.sort((a, b) => (b.x_per_y ?? -Infinity) - (a.x_per_y ?? -Infinity)),
      truncated: x.result.truncated || y.result.truncated,
      note: 'Moving together does not show that one causes the other.',
    };
  },
});
