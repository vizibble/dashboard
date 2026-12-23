import { z } from 'zod';

import { holds, round } from '@/mcp/core/math';
import { defineTool, ToolError } from '@/mcp/server/define-tool';
import {
  describeRange,
  ensureResult,
  idInput,
  metricKeyInput,
  organisationIdInput,
  resolveOrganisation,
  unitOf,
} from '@/mcp/server/results';
import { alertLimitOperators } from '@/mcp/upstream/schemas';

/** Read-only helpers for designing alerts from real history. Nothing here saves or sends anything. */

const rangeInput = z.enum(['24h', '7d', '30d']).default('7d').describe('How much history to look at.');

type SeriesBucket = { device_id: string | null; device_name: string | null; t: Date; value: number };

async function hourlyBuckets(
  ctx: Parameters<Parameters<typeof defineTool>[0]['run']>[1],
  organisationId: string,
  scope: { device_ids?: string[]; location_ids?: string[] },
  metricKey: string,
  aggregation: 'avg' | 'min' | 'max' | 'sum',
  range: '24h' | '7d' | '30d',
) {
  const batch = await ctx.api.analytics(ctx.delegation, organisationId, [
    {
      id: 'history',
      scope: { ...scope, include_child_locations: true },
      metric_key: metricKey,
      aggregation,
      mode: 'series',
      bucket_size: '1h',
      split_by_device: true,
      time_range: range,
    },
  ]);

  const result = ensureResult(batch.results[0]);

  const buckets: SeriesBucket[] = result.series.flatMap((s) =>
    s.points.flatMap((p) =>
      typeof p.value === 'number'
        ? [{ device_id: s.device_id, device_name: s.device_name, t: p.t, value: p.value }]
        : [],
    ),
  );

  return { result, buckets };
}

const scopeFields = {
  device_ids: z.array(z.uuid()).max(20).optional(),
  location_id: idInput('Location').optional().describe('Includes sub-locations.'),
};

function scopeOf(input: { device_ids?: string[]; location_id?: string }) {
  if (!input.device_ids?.length && !input.location_id) {
    throw new ToolError('invalid_input', 'Name the devices or the location to test against.');
  }

  return {
    device_ids: input.device_ids ?? [],
    location_ids: input.location_id ? [input.location_id] : [],
  };
}

const testAlert = defineTool({
  name: 'test_alert',
  title: 'Test an alert rule',
  description:
    'Dry run: shows how often a rule would have fired over recent history, per device, before it is saved. Nothing is created or sent. Uses hourly values, so it shows how often the condition held in an hour, not each individual reading. Use before create_alert to avoid a rule that fires constantly or never.',
  input: z
    .object({
      organisation_id: organisationIdInput,
      metric_key: metricKeyInput,
      operator: z.enum(alertLimitOperators),
      threshold: z.number().finite(),
      calculation: z
        .enum(['avg', 'min', 'max', 'sum'])
        .default('max')
        .describe('Which hourly figure is compared. Use max to see whether any reading crossed the limit.'),
      range: rangeInput,
      ...scopeFields,
    })
    .strict(),
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    const { result, buckets } = await hourlyBuckets(
      ctx,
      organisationId,
      scopeOf(input),
      input.metric_key,
      input.calculation,
      input.range,
    );

    const condition = { operator: input.operator, value: input.threshold };

    const byDevice = new Map<
      string,
      { name: string | null; hours: number; breaches: number; last: Date | null }
    >();

    buckets.forEach((b) => {
      const key = b.device_id ?? 'all';

      const row = byDevice.get(key) ?? { name: b.device_name, hours: 0, breaches: 0, last: null };

      row.hours += 1;

      if (holds(b.value, condition)) {
        row.breaches += 1;
        row.last = !row.last || b.t > row.last ? b.t : row.last;
      }

      byDevice.set(key, row);
    });

    const devices = [...byDevice.entries()]
      .map(([id, row]) => ({
        device_id: id,
        device_name: row.name,
        hours_checked: row.hours,
        hours_in_breach: row.breaches,
        percent_of_hours: round((row.breaches / row.hours) * 100, 1),
        last_breach: row.last?.toISOString() ?? null,
      }))
      .sort((a, b) => b.hours_in_breach - a.hours_in_breach);

    const total = devices.reduce((count, d) => count + d.hours_in_breach, 0);

    const checked = devices.reduce((count, d) => count + d.hours_checked, 0);

    let verdict = 'It would fire on a small share of the time.';

    if (checked === 0) {
      verdict = 'There is no data to test against.';
    } else if (total === 0) {
      verdict = 'It would not have fired. Check the threshold is not too loose.';
    } else if (total / checked > 0.25) {
      verdict = 'It would have fired for more than a quarter of the time, which is likely to be noisy.';
    }

    return {
      metric: result.metric && { key: result.metric.key, unit: unitOf(result.metric) },
      range: describeRange(result),
      rule: `${input.calculation} hourly ${input.metric_key} ${input.operator.replaceAll('_', ' ')} ${input.threshold}`,
      hours_checked: checked,
      hours_in_breach: total,
      devices: devices.slice(0, 20),
      verdict,
      note: 'Dry run only. Nothing was saved or sent.',
    };
  },
});

export const assistTools = [testAlert];
