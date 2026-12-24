import type { MetricInfo, Widget, WidgetThreshold } from '@/app/pages/dashboards/shared/types';

type Presentation = Pick<Widget, 'decimals' | 'show_unit' | 'true_label' | 'false_label' | 'aggregation'>;

/** Formats a reading for display. Missing values render as an em dash, never as 0. */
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

/** The number and its unit apart, so the unit can be set smaller beside a large value. */
export function formatValueParts(
  value: number | string | boolean | null | undefined,
  metric: MetricInfo | null,
  presentation: Presentation,
) {
  const text = formatValue(value, metric, presentation, { withUnit: false });

  const full = formatValue(value, metric, presentation);

  return { text, unit: full === text ? null : full.slice(text.length).trim() };
}

/** Threshold colour for a value: the highest band the value has reached. */
export function thresholdColor(value: number | null, thresholds: WidgetThreshold[]) {
  if (value === null) {
    return null;
  }
  let color: string | null = null;

  for (const threshold of thresholds.toSorted((a, b) => a.value - b.value)) {
    if (value >= threshold.value) {
      color = threshold.color;
    }
  }

  return color;
}
