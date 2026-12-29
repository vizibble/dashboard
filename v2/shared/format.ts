import type { DeviceState } from './activity';
import type { DeviceStatus, MetricInfo } from './analytics';
import type { TimeRange, Widget, WidgetThreshold } from './dashboards';

/** Labels and formatting used by both the web and mobile apps. */

export const TIME_RANGE_LABELS: Record<TimeRange, string> = {
  '1h': 'Last hour',
  '6h': 'Last 6 hours',
  '24h': 'Last 24 hours',
  '7d': 'Last 7 days',
  '30d': 'Last 30 days',
  today: 'Today',
  yesterday: 'Yesterday',
  this_week: 'This week',
  this_month: 'This month',
  current_shift: 'Current shift',
  previous_shift: 'Previous shift',
  custom: 'Custom date range',
};

export function connectivity(status: DeviceStatus['status'] | undefined) {
  if (status === 'online') {
    return { tone: 'green', label: 'Online' } as const;
  }
  if (status === 'offline') {
    return { tone: 'red', label: 'Offline' } as const;
  }

  return { tone: 'gray', label: 'Not seen yet' } as const;
}

type Presentation = Pick<Widget, 'decimals' | 'show_unit' | 'true_label' | 'false_label' | 'aggregation'>;

/** A missing value shows as a dash, not 0. Zero is a real reading. */
export function formatValue(
  value: number | string | boolean | null | undefined,
  metric: MetricInfo | null,
  presentation: Presentation,
  options: { withUnit?: boolean } = {},
) {
  if (value === null || value === undefined) {
    return '—';
  }
  if (typeof value === 'boolean') {
    return value ? presentation.true_label || 'On' : presentation.false_label || 'Off';
  }
  if (typeof value === 'string') {
    return value;
  }

  const isCount = presentation.aggregation === 'count';

  const decimals = isCount ? 0 : (presentation.decimals ?? (metric?.data_type === 'integer' ? 0 : 2));

  const text = new Intl.NumberFormat(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
  }).format(value);

  const symbol = !isCount && presentation.show_unit && options.withUnit !== false ? metric?.symbol : null;

  return symbol ? `${text} ${symbol}` : text;
}

/** Splits off the unit so it can be shown smaller next to a big number. */
export function formatValueParts(
  value: number | string | boolean | null | undefined,
  metric: MetricInfo | null,
  presentation: Presentation,
) {
  const text = formatValue(value, metric, presentation, { withUnit: false });

  const full = formatValue(value, metric, presentation);

  return { text, unit: full === text ? null : full.slice(text.length).trim() };
}

/** The highest threshold the value has reached. */
export function activeThreshold(value: number | null, thresholds: WidgetThreshold[]) {
  if (value === null) {
    return null;
  }

  const highestFirst = [...thresholds].sort((a, b) => a.value - b.value).reverse();

  return highestFirst.find((item) => value >= item.value) ?? null;
}

export function thresholdColor(value: number | null, thresholds: WidgetThreshold[]) {
  return activeThreshold(value, thresholds)?.color ?? null;
}

/** "6h 05m", or "14m" when it's under an hour. */
export function formatDuration(seconds: number) {
  const minutes = Math.round(seconds / 60);

  const hours = Math.floor(minutes / 60);

  return hours > 0 ? `${hours}h ${String(minutes % 60).padStart(2, '0')}m` : `${minutes}m`;
}

export const formatPercent = (value: number | null) => (value === null ? '—' : `${Math.round(value * 100)}%`);

/** "1,240 pcs". Only shows a decimal if there is one. */
export function formatQty(value: number | null, unit?: string | null) {
  if (value === null) {
    return '—';
  }

  return `${value.toLocaleString('en-IN', { maximumFractionDigits: 1 })}${unit ? ` ${unit}` : ''}`;
}

export const STATE_LABELS: Record<DeviceState, string> = { running: 'Running', idle: 'Idle', off: 'Off' };
