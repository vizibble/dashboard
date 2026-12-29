import type { Bucket } from '@/mcp/core/analysis';
import type { ToolContext } from '@/mcp/server/define-tool';
import { ensureResult, unitOf, type timeRange } from '@/mcp/server/results';

export const BUCKET_MINUTES = { '1m': 1, '5m': 5, '15m': 15, '1h': 60, '6h': 360, '1d': 1440, '1w': 10_080 };

export type BucketSize = keyof typeof BUCKET_MINUTES;

type SeriesRequest = {
  scope: { device_ids?: string[]; location_ids?: string[]; include_child_locations?: boolean };
  metric_keys: string[];
  bucket_size: BucketSize | 'auto';
  range: ReturnType<typeof timeRange>;
};

/**
 * Buckets per metric and device. Min and max come from the readings, so a short peak isn't lost in
 * an average. The value is the average, or for a running total (meter, counter) how much it rose:
 * the server refuses whichever of the two makes no sense for the metric.
 */
export async function bucketsOf(ctx: ToolContext, organisationId: string, request: SeriesRequest) {
  const calculations = ['avg', 'sum', 'increase', 'min', 'max'] as const;

  const batch = await ctx.api.analytics(
    ctx.delegation,
    organisationId,
    request.metric_keys.flatMap((key) =>
      calculations.map((aggregation) => ({
        id: `${key}|${aggregation}`,
        scope: request.scope,
        metric_key: key,
        aggregation,
        mode: 'series' as const,
        bucket_size: request.bucket_size,
        split_by_device: true,
        ...request.range,
      })),
    ),
  );

  const now = Date.now();

  return request.metric_keys.map((key) => {
    const of = (aggregation: string) => batch.results.find((r) => r.id === `${key}|${aggregation}`);

    const average = of('avg');

    const measured = average?.metric?.adds_up ? of('sum') : average;

    const result = ensureResult(average?.error ? of('increase') : measured);

    // Both are measured by how much was added in a bucket.
    const isCounter = Boolean(result.metric?.is_counter) || Boolean(result.metric?.adds_up);

    const numbers = (aggregation: string, deviceId: string | null) =>
      new Map(
        of(aggregation)
          ?.series.find((s) => s.device_id === deviceId)
          ?.points.map((p) => [p.t.getTime(), typeof p.value === 'number' ? p.value : null]),
      );

    return {
      key,
      result,
      isCounter,
      bucketSize: (result.range.bucket_size ?? '15m') as BucketSize,
      metric: result.metric && {
        key: result.metric.key,
        label: result.metric.label,
        unit: unitOf(result.metric),
        measured: isCounter ? 'amount added per bucket' : 'average per bucket',
      },
      devices: result.series.map((s) => {
        const low = numbers('min', s.device_id);

        const high = numbers('max', s.device_id);

        return {
          id: s.device_id,
          name: s.device_name,
          buckets: s.points
            .filter((p) => p.t.getTime() <= now)
            .map((p): Bucket => {
              const value = typeof p.value === 'number' ? p.value : null;

              return {
                t: p.t,
                value,
                min: isCounter ? value : (low.get(p.t.getTime()) ?? null),
                max: isCounter ? value : (high.get(p.t.getTime()) ?? null),
              };
            }),
        };
      }),
    };
  });
}
