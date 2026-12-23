import type { Aggregation, BucketSize, WidgetType } from '@/app/pages/dashboards/shared/types';

export const WIDGET_TYPE_LABELS: Record<WidgetType, { label: string; description: string }> = {
  kpi: {
    label: 'KPI',
    description: 'A key value with its change from the previous period',
  },
  line: {
    label: 'Line',
    description: 'Track how values change over time',
  },
  bar: {
    label: 'Bar',
    description: 'Compare totals or averages across time intervals',
  },
  gauge: {
    label: 'Gauge',
    description: 'See the current value against a defined range',
  },
  donut: {
    label: 'Donut',
    description: "Each machine's share of the total",
  },
  state: {
    label: 'Status timeline',
    description: 'Track machine states and status changes over time',
  },
  table: {
    label: 'Table',
    description: 'View individual readings in a table',
  },
  status: {
    label: 'Machine status',
    description: 'Which machines are running, idle or off, and since when',
  },
  oee: {
    label: 'OEE',
    description: 'Availability, performance and quality from the running rule',
  },
  activity: {
    label: 'Running timeline',
    description: 'Running, idle and off from the running rule',
  },
  losses: {
    label: 'Top losses',
    description: 'Why machines stood idle and pieces were rejected, biggest first',
  },
  breakdown: {
    label: 'By operator / item',
    description: 'Running time and output for each operator, item or other job detail',
  },
};

export const AGGREGATION_LABELS: Record<Aggregation, string> = {
  latest: 'Latest value',
  raw: 'Individual readings',
  avg: 'Average',
  min: 'Minimum',
  max: 'Maximum',
  sum: 'Total',
  count: 'Reading count',
  increase: 'Change over period',
};

export const BUCKET_SIZE_LABELS: Record<BucketSize, string> = {
  auto: 'Automatic',
  '1m': '1 minute',
  '5m': '5 minutes',
  '15m': '15 minutes',
  '1h': '1 hour',
  '6h': '6 hours',
  '1d': '1 day',
  '1w': '1 week',
};

export const MISSING_REASON_LABELS = {
  metric_not_in_template: "doesn't measure this parameter",
  incompatible_type: 'reports this parameter in an incompatible format',
  no_data: 'has no readings for this period',
} as const;

export const WIDTH_OPTIONS = [
  { value: 3, label: 'Small' },
  { value: 4, label: 'Medium' },
  { value: 6, label: 'Half width' },
  { value: 8, label: 'Wide' },
  { value: 12, label: 'Full width' },
] as const;

export const HEIGHT_OPTIONS = [
  { value: 1, label: 'Short' },
  { value: 2, label: 'Normal' },
  { value: 3, label: 'Tall' },
  { value: 4, label: 'Extra tall' },
] as const;
