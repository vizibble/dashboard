import { useCallback } from 'react';

import { CHART_MOTION, type ChartTheme } from '@/app/pages/dashboards/shared/lib/chart-theme';
import { formatValue, formatValueParts, thresholdColor } from '@/app/pages/dashboards/shared/lib/format';
import { EChart } from '@/app/pages/dashboards/shared/widgets/echart';
import { valueRange } from '@/app/pages/dashboards/shared/widgets/scale';
import type { WidgetViewProps } from '@/app/pages/dashboards/shared/widgets/types';

const START_ANGLE = 215;

const END_ANGLE = -35;

const CENTER: [string, string] = ['50%', '60%'];

/** Threshold bands as ECharts colour stops: each band colours the arc from its value up to the next. */
function bandStops(
  presentation: WidgetViewProps['presentation'],
  range: { min: number; max: number },
  base: string,
) {
  const span = range.max - range.min;

  const bands = presentation.thresholds
    .filter((threshold) => threshold.value > range.min && threshold.value <= range.max)
    .sort((a, b) => a.value - b.value);

  const stops: [number, string][] = [];

  let color = base;

  for (const band of bands) {
    stops.push([(band.value - range.min) / span, color]);
    color = band.color;
  }
  stops.push([1, color]);

  return stops;
}

/**
 * A single level as a filled arc against a configured range, with threshold bands on a thin
 * outer ring. With no reading the arc stays empty rather than showing 0.
 */
export function GaugeWidget({ presentation, result }: WidgetViewProps) {
  const reading = result.values[0]?.value;

  const value = typeof reading === 'number' ? reading : null;

  const option = useCallback(
    (theme: ChartTheme) => {
      const range = valueRange(presentation);

      // Canvas cannot resolve CSS variables, so fall back to the resolved theme colour.
      const base = presentation.color ?? theme.series[0] ?? theme.muted;

      const color = (value !== null && thresholdColor(value, presentation.thresholds)) || base;

      const { text, unit } = formatValueParts(value, result.metric, presentation);

      const shared = {
        type: 'gauge',
        min: range.min,
        max: range.max,
        startAngle: START_ANGLE,
        endAngle: END_ANGLE,
        center: CENTER,
        silent: true,
      };

      const series: Record<string, unknown>[] = [
        {
          ...shared,
          radius: '88%',
          splitNumber: 1,
          progress: {
            show: value !== null,
            roundCap: true,
            width: 14,
            itemStyle: { color },
          },
          axisLine: {
            roundCap: true,
            lineStyle: { width: 14, color: [[1, theme.border]] },
          },
          pointer: { show: false },
          anchor: { show: false },
          axisTick: { show: false },
          splitLine: { show: false },
          axisLabel: {
            color: theme.muted,
            fontSize: 10,
            distance: -2,
            formatter: (label: number) =>
              formatValue(label, result.metric, presentation, { withUnit: false }),
          },
          title: { show: false },
          detail: {
            valueAnimation: false,
            offsetCenter: [0, '0%'],
            formatter: () => (unit ? `{value|${text}}\n{unit|${unit}}` : `{value|${text}}`),
            rich: {
              value: { fontSize: 24, fontWeight: 600, color: value === null ? theme.muted : theme.text },
              unit: { fontSize: 11, color: theme.muted, padding: [4, 0, 0, 0] },
            },
          },
          data: [{ value: value ?? range.min }],
        },
      ];

      // Threshold bands on a thin outer ring, so the arc itself stays a single clear colour.
      if (presentation.thresholds.length > 0) {
        series.push({
          ...shared,
          radius: '100%',
          axisLine: {
            lineStyle: {
              width: 3,
              color: bandStops(presentation, range, base),
            },
          },
          progress: { show: false },
          pointer: { show: false },
          anchor: { show: false },
          axisTick: { show: false },
          splitLine: { show: false },
          axisLabel: { show: false },
          title: { show: false },
          detail: { show: false },
          silent: true,
          data: [],
        });
      }

      return { ...CHART_MOTION, series };
    },
    [presentation, result.metric, value],
  );

  return (
    <EChart
      option={option}
      label={`${presentation.title}: ${formatValue(value, result.metric, presentation)}`}
    />
  );
}
