import { aggregationsByDataType, aggregationsByWidget, dataTypesByWidget } from '@vizibble/shared/dashboards';

import type { Aggregation, DiscoveredMetric, WidgetType } from '@/app/pages/dashboards/shared/types';

/** What each chart type can show, and which settings apply to it. */

const TIME_SERIES_TYPES: readonly WidgetType[] = ['line', 'area', 'bar'];

/** Widgets drawn from readings grouped into time intervals. */
const BUCKETED_TYPES: readonly WidgetType[] = ['stat', 'line', 'area', 'bar'];

const SPLITTABLE_TYPES: readonly WidgetType[] = [
  'kpi',
  'line',
  'area',
  'bar',
  'linear',
  'indicator',
  'donut',
];

const RANGED_TYPES: readonly WidgetType[] = [
  'gauge',
  'radial',
  'thermometer',
  'level',
  'battery',
  'linear',
  'line',
  'area',
  'bar',
];

/** Widgets drawn from the device template's running rule, not from a chosen reading. */
const RULE_TYPES: readonly WidgetType[] = ['oee', 'activity', 'breakdown'];

/** Widgets that show the unit nowhere else: charts label their axis and value widgets their number. */
const UNIT_IN_TITLE_TYPES: readonly WidgetType[] = ['table', 'map'];

/** Whether the widget takes its data from the template's running rule. */
export function isRuleType(type: WidgetType) {
  return RULE_TYPES.includes(type);
}

/** Whether the widget plots values over time. */
export function isTimeSeries(type: WidgetType) {
  return TIME_SERIES_TYPES.includes(type);
}

/** Whether the widget groups readings into time buckets. */
export function usesTimeIntervals(type: WidgetType) {
  return BUCKETED_TYPES.includes(type);
}

/** Whether the unit is shown beside the widget's title. */
export function showsUnitInTitle(type: WidgetType) {
  return UNIT_IN_TITLE_TYPES.includes(type);
}

/** Widgets that can show one value or line per device. */
export function canSplitByDevice(type: WidgetType) {
  return SPLITTABLE_TYPES.includes(type);
}

/** Widgets with a numeric axis or dial range. */
export function hasValueRange(type: WidgetType) {
  return RANGED_TYPES.includes(type);
}

/** Whether the reading is a number or an integer. */
export function isNumericMetric(metric: Pick<DiscoveredMetric, 'data_type'> | undefined) {
  return metric?.data_type === 'number' || metric?.data_type === 'integer';
}

/**
 * A running total (meter, counter) only makes sense as its change over a period, its latest
 * reading or its min/max; adding or averaging the readings gives nonsense. Other readings never
 * offer "change over period".
 */
export function suitsCounter(aggregation: Aggregation, isCounter: boolean) {
  return isCounter ? aggregation !== 'sum' && aggregation !== 'avg' : aggregation !== 'increase';
}

/** Calculations the visualisation offers, narrowed to what the chosen parameter supports. */
export function aggregationOptions(type: WidgetType, metric: DiscoveredMetric | undefined) {
  return aggregationsByWidget[type].filter(
    (aggregation) =>
      !metric ||
      (aggregationsByDataType[metric.data_type].includes(aggregation) &&
        suitsCounter(aggregation, metric.is_counter)),
  );
}

/** The visualisation that suits a kind of value best. */
export function suggestWidgetType(metric: Pick<DiscoveredMetric, 'data_type'>): WidgetType {
  return metric.data_type === 'boolean' || metric.data_type === 'string' ? 'state' : 'line';
}

/** The parameter a new widget starts with: the first numeric one, else the first available. */
export function defaultMetric(metrics: DiscoveredMetric[]) {
  return metrics.find(isNumericMetric) ?? metrics[0];
}

/**
 * Whether a visualisation can show the chosen parameter, or, before one is chosen, any
 * parameter the devices record. With no parameters known yet, nothing is ruled out.
 */
function canShowType(type: WidgetType, metrics: DiscoveredMetric[], metric: DiscoveredMetric | undefined) {
  if (metrics.length === 0 || isRuleType(type)) {
    return true;
  }
  if (type === 'map') {
    return metrics.filter(isNumericMetric).length >= 2 && (!metric || isNumericMetric(metric));
  }
  if (metric) {
    return dataTypesByWidget[type].includes(metric.data_type);
  }

  return metrics.some((item) => dataTypesByWidget[type].includes(item.data_type));
}

const DATA_KIND_LABELS: Record<DiscoveredMetric['data_type'], string> = {
  number: 'numeric',
  integer: 'numeric',
  boolean: 'on/off',
  string: 'text',
};

/** Why a chart type cannot be used with the current parameters, or null when it can. */
export function unavailableReason(
  type: WidgetType,
  metrics: DiscoveredMetric[],
  metric: DiscoveredMetric | undefined,
): string | null {
  if (canShowType(type, metrics, metric)) {
    return null;
  }
  if (type === 'map') {
    return 'A map needs a numeric parameter to show, plus two numeric parameters for latitude and longitude.';
  }
  const kinds = [...new Set(dataTypesByWidget[type].map((dataType) => DATA_KIND_LABELS[dataType]))];

  return `This chart type needs a ${kinds.join(' or ')} parameter.`;
}
