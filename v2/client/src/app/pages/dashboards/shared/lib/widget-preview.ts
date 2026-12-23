import type { AnalyticsResult, DiscoveredMetric, WidgetInput } from '@/app/pages/dashboards/shared/types';
import type { WidgetPresentation } from '@/app/pages/dashboards/shared/widgets/types';

/** The unsaved input as the presentation settings a visualisation reads. */
export function toPresentation(values: WidgetInput): WidgetPresentation {
  return {
    title: values.title || 'Preview',
    type: values.type,
    aggregation: values.aggregation ?? null,
    decimals: values.decimals ?? null,
    show_unit: values.show_unit ?? true,
    show_legend: values.show_legend ?? true,
    color: values.color ?? null,
    min_value: values.min_value ?? null,
    max_value: values.max_value ?? null,
    true_label: values.true_label ?? null,
    false_label: values.false_label ?? null,
    thresholds: (values.thresholds ?? []).map((threshold) => ({
      ...threshold,
      label: threshold.label ?? null,
    })),
  };
}

const POINTS = 48;

const PERIOD_MS = 24 * 60 * 60 * 1000;

const SPLIT_DEVICES = 3;

type SampleValue = number | boolean | string;

/**
 * The span sample numbers move within: the widget's own range when set, else 0–100
 * (0–360° for a compass).
 */
function sampleSpan(values: WidgetInput) {
  const fallbackMax = values.type === 'compass' ? 360 : 100;

  const low = values.min_value ?? 0;

  const high = values.max_value ?? (low < fallbackMax ? fallbackMax : low + 100);

  return low < high ? { low, high } : { low: high, high: low + 1 };
}

/** A smooth, repeatable reading for a point in time: the preview never jumps between renders. */
function sampleNumber(step: number, device: number, span: { low: number; high: number }) {
  const wave = 0.5 + 0.28 * Math.sin((step + device * 9) / 7) + 0.1 * Math.sin((step + device * 5) / 2.3);

  const level = Math.min(Math.max(wave + (device - 1) * 0.08, 0.04), 0.96);

  return Math.round((span.low + level * (span.high - span.low)) * 10) / 10;
}

/** On/off in uneven runs, as a machine would cycle. */
function sampleState(step: number, device: number) {
  return Math.sin((step + device * 11) / 4) + 0.4 * Math.sin(step / 1.7) > -0.2;
}

/**
 * Sample readings shaped like a real result, used only to draw the editor preview. Both the
 * per-device values and the series over time are filled, so every visualisation finds what it reads.
 */
export function previewResult(values: WidgetInput, metric: DiscoveredMetric | undefined): AnalyticsResult {
  const dataType = metric?.data_type ?? 'number';

  const span = sampleSpan(values);

  const isCount = values.aggregation === 'count';

  // Mirrors the real query: only a headline value with a calculation has a previous period.
  const comparesPrevious =
    values.type === 'kpi' &&
    values.compare_previous !== false &&
    values.aggregation !== 'latest' &&
    values.aggregation !== 'raw';

  const sample = (step: number, device: number): SampleValue => {
    if (dataType === 'boolean') {
      return sampleState(step, device);
    }
    if (dataType === 'string') {
      return sampleState(step, device) ? 'Running' : 'Idle';
    }
    const value = sampleNumber(step, device, span);

    return isCount || dataType === 'integer' ? Math.round(value) : value;
  };

  const deviceCount = values.split_by_device
    ? Math.min(Math.max(metric?.device_count ?? SPLIT_DEVICES, 2), SPLIT_DEVICES)
    : 1;

  const devices = Array.from({ length: deviceCount }, (_, index) => ({
    device_id: `sample-${index + 1}`,
    device_name: deviceCount > 1 ? `Machine ${index + 1}` : (metric?.label ?? 'All machines'),
  }));

  const to = new Date();

  const from = new Date(to.getTime() - PERIOD_MS);

  const stepMs = PERIOD_MS / (POINTS - 1);

  return {
    id: 'preview',
    error: null,
    metric: {
      key: metric?.key ?? 'sample',
      label: metric?.label ?? 'Sample',
      unit: metric?.unit ?? null,
      symbol: metric?.symbol ?? null,
      data_type: dataType,
      is_counter: metric?.is_counter ?? false,
    },
    range: { from, to, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone, bucket_size: null },
    series: devices.map((device, index) => ({
      ...device,
      points: Array.from({ length: POINTS }, (_, step) => ({
        t: new Date(from.getTime() + step * stepMs),
        value: sample(step, index),
        count: 1,
      })),
    })),
    values: devices.map((device, index) => {
      const value = sample(POINTS - 1, index);

      return {
        ...device,
        value,
        t: to,
        count: 1,
        previous: comparesPrevious ? sample(POINTS - 13, index) : undefined,
        // A small spread around central London, so a map preview has somewhere to put its pins.
        latitude: 51.5 + index * 0.02,
        longitude: -0.12 + index * 0.03,
      };
    }),
    missing: [],
    truncated: false,
    duration_ms: 0,
  };
}
