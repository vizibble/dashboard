import {
  machineStateMetric,
  meetsCondition,
  type AlertOperator,
  type AlertSource,
} from '@vizibble/shared/alerts';
import type { MetricInfo, ParsedAnalyticsQuery } from '@vizibble/shared/analytics';

import { machineStateValues } from '@/lib/alerts/machine-state';
import { runAnalyticsBatch } from '@/lib/analytics/analytics-engine';
import type { Calendar } from '@/lib/analytics/time-range';
import { ApiError } from '@/lib/core/http';
import type { AlertRuleRow, CheckedPeriod, DeviceCheck } from '@/models/alerts.models';

export type EvaluatedRule = Pick<AlertRuleRow, 'metricKey' | 'operator' | 'threshold' | 'calculation'> & {
  sources: AlertSource[];
};

export type Evaluation = { checks: DeviceCheck[]; metric: MetricInfo | null };

function scopeOf(sources: AlertSource[]) {
  return {
    device_ids: sources.flatMap((source) => (source.device_id ? [source.device_id] : [])),
    location_ids: sources.flatMap((source) => (source.location_id ? [source.location_id] : [])),
    template_ids: sources.flatMap((source) => (source.template_id ? [source.template_id] : [])),
    include_child_locations: true,
  };
}

/**
 * Measures every device a rule watches, through the same engine as dashboards, and says which
 * meet the condition. Without a period it reads the newest value; with one it summarises that
 * finished hour, day or week the way the rule asks (average, lowest, highest or total).
 */
export async function evaluateAlert(
  rule: EvaluatedRule,
  calendar: Calendar,
  period: CheckedPeriod | null = null,
): Promise<Evaluation> {
  const { values, metric } = await measure(rule, calendar, period);

  const operator = rule.operator as AlertOperator;

  const limit = Number(rule.threshold);

  const checks = values.flatMap((entry): DeviceCheck[] => {
    if (!entry.device_id) {
      return [];
    }
    const value = typeof entry.value === 'number' ? entry.value : null;

    return [
      {
        deviceId: entry.device_id,
        deviceName: entry.device_name ?? 'Machine',
        value,
        meets: value !== null && meetsCondition(value, operator, limit),
      },
    ];
  });

  return { checks, metric };
}

/** Each machine's value: what the system measures about it, or a summary of its readings. */
async function measure(rule: EvaluatedRule, calendar: Calendar, period: CheckedPeriod | null) {
  const state = machineStateMetric(rule.metricKey);

  if (state) {
    const values = await machineStateValues(
      state.key,
      scopeOf(rule.sources),
      Number(rule.threshold),
      calendar,
    );

    return { values, metric: state };
  }
  const query: ParsedAnalyticsQuery = {
    id: 'alert',
    scope: scopeOf(rule.sources),
    metric_key: rule.metricKey ?? '',
    aggregation: (period ? rule.calculation : 'latest') as ParsedAnalyticsQuery['aggregation'],
    mode: 'summary',
    bucket_size: 'auto',
    split_by_device: true,
    time_range: period ? 'custom' : '24h',
    time_from: period ? period.from.toISOString() : null,
    time_to: period ? period.to.toISOString() : null,
    compare_previous: false,
  };

  const [result] = await runAnalyticsBatch(calendar, [query]);

  if (!result) {
    throw new Error('The alert check returned no result');
  }
  if (result.error) {
    throw new ApiError(400, result.error);
  }

  return { values: result.values, metric: result.metric };
}
