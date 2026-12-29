import { z } from 'zod';

import { convertUnit, mean, median, percentile, round, slopePerHour, stddev, sum } from '@/mcp/core/math';
import { findUnusualTool, relateMetrics } from '@/mcp/modules/analytics/patterns';
import { BUCKET_MINUTES, bucketsOf, type BucketSize } from '@/mcp/modules/analytics/series';
import { defineTool, ToolError, type ToolContext } from '@/mcp/server/define-tool';
import {
  describeRange,
  idInput,
  metricKeyInput,
  organisationIdInput,
  periodInput,
  resolveOrganisation,
  timeRange,
} from '@/mcp/server/results';

/**
 * Analysis tools. Every figure is computed here from the data, never by the model. A bucket
 * with no readings is skipped, never counted as zero.
 */

const bucketInput = z
  .enum(['1m', '5m', '15m', '1h', '6h', '1d', '1w'])
  .default('15m')
  .describe('Resolution used for the calculation. Finer buckets are more precise but cover less time.');

async function numericSeries(
  ctx: ToolContext,
  organisationId: string,
  input: {
    device_id: string;
    metric_key: string;
    bucket_size: BucketSize;
    period?: Parameters<typeof timeRange>[0]['period'];
    from?: string;
    to?: string;
  },
) {
  const [series] = await bucketsOf(ctx, organisationId, {
    scope: { device_ids: [input.device_id] },
    metric_keys: [input.metric_key],
    bucket_size: input.bucket_size,
    range: timeRange(input),
  });

  if (!series) {
    throw new ToolError('internal', 'No result was returned.');
  }
  const buckets = series.devices[0]?.buckets ?? [];

  return {
    ...series,
    points: buckets.flatMap((b) => (b.value === null ? [] : [{ ...b, value: b.value }])),
    bucketsTotal: buckets.length,
    truncated: series.result.truncated,
  };
}

const seriesInput = {
  organisation_id: organisationIdInput,
  device_id: idInput('Device'),
  metric_key: metricKeyInput,
  bucket_size: bucketInput,
  ...periodInput,
};

// 1. calculate

const numberOrNull = z.number().finite().nullable();

const calculate = defineTool({
  name: 'calculate',
  title: 'Calculate',
  description:
    'Exact arithmetic for figures already in hand: add, subtract, multiply, divide, percent change, percent of, or unit conversion (power, energy, pressure, speed, length, time, volume, temperature). Use it instead of doing sums yourself. A null input is a missing reading and is refused, never treated as zero.',
  input: z
    .object({
      operation: z.enum(['add', 'subtract', 'multiply', 'divide', 'percent_change', 'percent_of', 'convert']),
      values: z
        .array(numberOrNull)
        .min(1)
        .max(50)
        .describe(
          'add/multiply: any count. subtract/divide: [a, b]. percent_change: [old, new]. percent_of: [part, whole]. convert: [value].',
        ),
      from_unit: z.string().max(12).optional().describe('convert only, e.g. "kW".'),
      to_unit: z.string().max(12).optional().describe('convert only, e.g. "MW".'),
      decimals: z.number().int().min(0).max(10).default(3),
    })
    .strict(),
  // eslint-disable-next-line @typescript-eslint/require-await -- pure arithmetic; the tool contract is async
  async run(input) {
    if (input.values.some((value) => value === null)) {
      throw new ToolError(
        'invalid_input',
        "A value is missing (null). A missing reading is not zero, so nothing was calculated. Say it's missing, or pick a period that has data.",
      );
    }
    const values = input.values as number[];

    const pair = () => {
      const [a, b] = values;

      if (values.length !== 2 || a === undefined || b === undefined) {
        throw new ToolError('invalid_input', `${input.operation} needs exactly two values.`);
      }

      return [a, b] as const;
    };

    const finish = (value: number, extra: Record<string, unknown> = {}) => {
      if (!Number.isFinite(value)) {
        throw new ToolError('invalid_input', "That doesn't give a finite number.");
      }

      return { operation: input.operation, result: round(value, input.decimals), ...extra };
    };

    switch (input.operation) {
      case 'add':
        return finish(sum(values));
      case 'multiply':
        return finish(values.reduce((product, value) => product * value, 1));
      case 'subtract': {
        const [a, b] = pair();

        return finish(a - b);
      }
      case 'divide': {
        const [a, b] = pair();

        if (b === 0) {
          throw new ToolError('invalid_input', "Can't divide by zero.");
        }

        return finish(a / b);
      }
      case 'percent_of': {
        const [part, whole] = pair();

        if (whole === 0) {
          throw new ToolError('invalid_input', "Can't take a percentage of zero.");
        }

        return finish((part / whole) * 100, { unit: '%' });
      }
      case 'percent_change': {
        const [before, after] = pair();

        if (before === 0) {
          throw new ToolError('invalid_input', "Percent change from zero isn't defined.");
        }

        return finish(((after - before) / Math.abs(before)) * 100, { unit: '%' });
      }
      default: {
        const [value] = values;

        if (value === undefined || !input.from_unit || !input.to_unit) {
          throw new ToolError('invalid_input', 'convert needs one value, from_unit and to_unit.');
        }
        const converted = convertUnit(value, input.from_unit, input.to_unit);

        if (converted === null) {
          throw new ToolError(
            'invalid_input',
            `Can't convert ${input.from_unit} to ${input.to_unit}: they aren't the same kind of unit, or aren't supported.`,
          );
        }

        return finish(converted, { unit: input.to_unit });
      }
    }
  },
});

// 2. series_stats

const seriesStats = defineTool({
  name: 'series_stats',
  title: 'Series statistics',
  description:
    'Mean, median, percentiles, standard deviation, minimum, maximum and rate of change (per hour) of one metric on one device over a period. Minimum and maximum are true readings; the rest is over bucket averages. A running total (energy meter, counter) is measured by how much it rose per bucket, with the total rise. Buckets without readings are skipped and reported, never counted as zero.',
  input: z
    .object({
      ...seriesInput,
      percentiles: z.array(z.number().min(0).max(100)).max(6).default([5, 25, 75, 95]),
    })
    .strict(),
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    const { result, points, bucketsTotal, metric, truncated, isCounter } = await numericSeries(
      ctx,
      organisationId,
      input,
    );

    const values = points.map((p) => p.value);

    if (values.length === 0) {
      return { metric, range: describeRange(result), note: 'No readings in this period.', buckets: 0 };
    }
    const first = points[0];

    const last = points.at(-1);

    if (!first || !last) {
      return { metric, range: describeRange(result), buckets: 0 };
    }

    const slope = slopePerHour(points.map((p) => ({ t: p.t.getTime(), value: p.value })));

    return {
      metric,
      range: describeRange(result),
      bucket_size: input.bucket_size,
      buckets_with_data: values.length,
      buckets_without_data: bucketsTotal - values.length,
      total: isCounter ? round(sum(values)) : undefined,
      mean: round(mean(values) ?? 0),
      median: round(median(values) ?? 0),
      standard_deviation: round(stddev(values) ?? 0),
      minimum: round(Math.min(...points.map((p) => p.min ?? p.value))),
      maximum: round(Math.max(...points.map((p) => p.max ?? p.value))),
      percentiles: Object.fromEntries(
        input.percentiles.map((p) => [`p${p}`, round(percentile(values, p) ?? 0)]),
      ),
      change: {
        first: round(first.value),
        last: round(last.value),
        absolute: round(last.value - first.value),
        percent: first.value !== 0 ? round(((last.value - first.value) / Math.abs(first.value)) * 100) : null,
      },
      rate_of_change_per_hour: slope === null ? null : round(slope),
      truncated,
    };
  },
});

// 3. time_in_state

const timeInState = defineTool({
  name: 'time_in_state',
  title: 'Time in state',
  description:
    "How long one metric on one device was above, below or between thresholds, as hours and a percentage of the period; or `uptime` for how much of the period the device was reporting data. Use for 'how long was it over 80 °C' or 'how much of today was it running'. Time is counted in whole buckets, so precision equals the bucket size. For a running total the threshold applies to its rise per bucket.",
  input: z
    .object({
      ...seriesInput,
      state: z.enum(['above', 'below', 'between', 'uptime']),
      threshold: z.number().optional().describe('above/below: the limit.'),
      lower: z.number().optional().describe('between: the lower limit (inclusive).'),
      upper: z.number().optional().describe('between: the upper limit (inclusive).'),
    })
    .strict(),
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    if ((input.state === 'above' || input.state === 'below') && input.threshold === undefined) {
      throw new ToolError('invalid_input', `${input.state} needs a threshold.`);
    }
    if (input.state === 'between' && (input.lower === undefined || input.upper === undefined)) {
      throw new ToolError('invalid_input', 'between needs lower and upper.');
    }
    const { result, points, bucketsTotal, metric } = await numericSeries(ctx, organisationId, input);

    if (bucketsTotal === 0) {
      return { metric, range: describeRange(result), note: 'No buckets in this period.' };
    }
    const hoursPerBucket = BUCKET_MINUTES[input.bucket_size] / 60;

    const inState = (value: number) => {
      if (input.state === 'above') {
        return value > (input.threshold as number);
      }
      if (input.state === 'below') {
        return value < (input.threshold as number);
      }
      if (input.state === 'between') {
        return value >= (input.lower as number) && value <= (input.upper as number);
      }

      return true;
    };

    const matching = points.filter((p) => inState(p.value)).length;

    const base = {
      metric,
      range: describeRange(result),
      bucket_size: input.bucket_size,
      state: input.state,
    };

    if (input.state === 'uptime') {
      return {
        ...base,
        hours_reporting: round(matching * hoursPerBucket, 2),
        hours_silent: round((bucketsTotal - matching) * hoursPerBucket, 2),
        uptime_percent: round((matching / bucketsTotal) * 100, 1),
      };
    }

    return {
      ...base,
      threshold: input.threshold ?? { lower: input.lower, upper: input.upper },
      hours_in_state: round(matching * hoursPerBucket, 2),
      percent_of_period: round((matching / bucketsTotal) * 100, 1),
      percent_of_time_with_data: points.length > 0 ? round((matching / points.length) * 100, 1) : null,
      hours_without_data: round((bucketsTotal - points.length) * hoursPerBucket, 2),
      note:
        points.length < bucketsTotal
          ? 'Buckets with no readings are not counted as in the state.'
          : undefined,
    };
  },
});

export const tools = [calculate, seriesStats, timeInState, findUnusualTool, relateMetrics];
