import { useCallback, useState } from 'react';

import {
  CHART_FONT,
  CHART_MOTION,
  chartGridLine,
  chartTooltip,
  type ChartTheme,
} from '@/app/pages/dashboards/shared/lib/chart-theme';
import { formatValue } from '@/app/pages/dashboards/shared/lib/format';
import { EChart } from '@/app/pages/dashboards/shared/widgets/echart';
import type { WidgetViewProps } from '@/app/pages/dashboards/shared/widgets/types';
import { formatTimestamp } from '@/app/shared/utils/time/format-date';

/** Touch screens have no hover, so the zoom reset stays visible. */
const COARSE_POINTER = matchMedia('(pointer: coarse)').matches;

const DAY_IN_MS = 24 * 60 * 60 * 1000;

const UNIT_IN_MS: Record<string, number> = { m: 60_000, h: 3_600_000, d: DAY_IN_MS, w: 7 * DAY_IN_MS };

/** A range that ended longer ago than this is history, with no current bar in it. */
const LIVE_WITHIN_MS = 5 * 60_000;

/** Bars before the current hour, day… are faded so the current one stands out. */
const PAST_BAR = { opacity: 0.4 };

/** Above this many points a series switches to ECharts' large, progressive rendering. */
const LARGE_SERIES_POINTS = 2_000;

/** Whether a bar's time is over. Always false for a range in the past, so it isn't faded as a whole. */
function pastBar({ to, bucket_size }: WidgetViewProps['result']['range'], now: number) {
  const length = parseInt(bucket_size ?? '', 10) * (UNIT_IN_MS[bucket_size?.slice(-1) ?? ''] ?? NaN);

  const isLive = now - to.getTime() < LIVE_WITHIN_MS;

  return (start: number) => isLive && start + length <= now;
}

function getSeriesName(
  deviceName: string | null | undefined,
  metricLabel: string | undefined,
  seriesCount: number,
  index: number,
) {
  if (deviceName) {
    return deviceName;
  }
  if (seriesCount > 1) {
    return `Series ${index + 1}`;
  }

  return metricLabel || 'All devices';
}

function getSeriesColor(
  theme: ChartTheme,
  customColor: string | null | undefined,
  seriesCount: number,
  index: number,
) {
  if (customColor && seriesCount === 1) {
    return customColor;
  }

  const palette = theme.series.length > 0 ? theme.series : [theme.text];

  return palette[index % palette.length] ?? theme.text;
}

export function TimeSeriesWidget({ presentation, result }: WidgetViewProps) {
  const [active, setActive] = useState(false);

  const option = useCallback(
    (theme: ChartTheme) => {
      const { type, show_unit, show_legend, aggregation, color, thresholds } = presentation;

      const { series, range, metric } = result;

      const isBar = type === 'bar';

      const isPast = pastBar(range, Date.now());

      const hasMultipleSeries = series.length > 1;

      const showLegend = show_legend && hasMultipleSeries;

      const rangeInDays = (range.to.getTime() - range.from.getTime()) / DAY_IN_MS;

      const unit = show_unit && aggregation !== 'count' ? metric?.symbol : undefined;

      const dateFormatter =
        rangeInDays > 2
          ? new Intl.DateTimeFormat(undefined, {
              timeZone: range.timezone,
              day: 'numeric',
              month: 'short',
            })
          : null;

      return {
        ...CHART_MOTION,
        textStyle: { fontFamily: CHART_FONT },

        grid: {
          left: 8,
          right: 12,
          top: 28,
          bottom: showLegend ? 34 : 12,
          containLabel: true,
        },

        color: theme.series,

        toolbox: {
          show: false,
          right: 0,
          top: 0,
          itemSize: 13,
          itemGap: 6,
          iconStyle: {
            borderColor: theme.muted,
          },
          emphasis: {
            iconStyle: {
              borderColor: theme.text,
              textFill: theme.text,
            },
          },
          feature: {
            dataZoom: {
              yAxisIndex: 'none',
              title: {
                zoom: 'Zoom to selection',
                back: 'Undo zoom',
              },
            },
            restore: {
              title: 'Reset zoom',
            },
          },
        },

        dataZoom: [
          {
            type: 'inside',
            xAxisIndex: 0,
            filterMode: 'none',
            // Ctrl+scroll to zoom, drag to pan; the toolbox resets.
            zoomOnMouseWheel: 'ctrl',
            // On touch a drag must scroll the page, not pan the chart.
            moveOnMouseMove: !matchMedia('(pointer: coarse)').matches,
            moveOnMouseWheel: false,
          },
        ],

        tooltip: {
          trigger: 'axis',
          ...chartTooltip(theme),
          valueFormatter: (value: unknown) =>
            formatValue(
              typeof value === 'number' && Number.isFinite(value) ? value : null,
              metric,
              presentation,
            ),
          axisPointer: {
            type: isBar ? 'shadow' : 'line',
          },
        },

        legend: {
          show: showLegend,
          bottom: 0,
          type: 'scroll',
          icon: 'roundRect',
          itemWidth: 10,
          itemHeight: 4,
          textStyle: {
            color: theme.muted,
            fontSize: 11,
          },
        },

        xAxis: {
          type: 'time',
          min: range.from.getTime(),
          max: range.to.getTime(),

          axisLine: {
            lineStyle: {
              color: theme.border,
            },
          },

          axisTick: {
            show: false,
          },

          axisLabel: {
            color: theme.muted,
            fontSize: 11,
            hideOverlap: true,
            formatter: (value: number) =>
              dateFormatter
                ? dateFormatter.format(value)
                : formatTimestamp(new Date(value), range.timezone, false),
          },

          splitLine: {
            show: false,
          },
        },

        yAxis: {
          type: 'value',
          name: unit,
          nameTextStyle: {
            color: theme.muted,
            fontSize: 11,
            align: 'left',
          },

          min: presentation.min_value ?? undefined,
          max: presentation.max_value ?? undefined,
          scale: presentation.min_value == null,

          axisLabel: {
            color: theme.muted,
            fontSize: 11,
          },

          axisLine: { show: false },

          axisTick: { show: false },

          splitLine: chartGridLine(theme),
        },

        series: series.map((item, index) => {
          const seriesColor = getSeriesColor(theme, color, series.length, index);

          const validPointCount = item.points.reduce(
            (count, point) => count + (point.value !== null ? 1 : 0),
            0,
          );

          const chartSeries: Record<string, unknown> = {
            name: getSeriesName(item.device_name, metric?.label, series.length, index),

            type: isBar ? 'bar' : 'line',

            smooth: !isBar && item.points.length <= LARGE_SERIES_POINTS ? 0.25 : false,

            showSymbol: validPointCount <= 1,
            symbol: 'circle',
            symbolSize: 5,

            connectNulls: false,

            itemStyle: {
              color: seriesColor,
            },

            lineStyle: {
              color: seriesColor,
              width: 1.75,
            },

            barMaxWidth: 18,

            // Long lines are thinned to the points that keep their shape, and very long
            // series render in chunks, so months of readings stay smooth to pan and hover.
            sampling: 'lttb',
            large: isBar && item.points.length > LARGE_SERIES_POINTS,
            progressive: LARGE_SERIES_POINTS,

            data: item.points.map((point) => {
              const value = [point.t.getTime(), point.value];

              return isBar && isPast(point.t.getTime()) ? { value, itemStyle: PAST_BAR } : value;
            }),
          };

          // Render threshold lines only once to avoid duplication.
          if (index === 0 && thresholds.length > 0) {
            chartSeries.markLine = {
              silent: true,
              symbol: 'none',
              label: {
                show: false,
              },
              data: thresholds.map((threshold) => ({
                yAxis: threshold.value,
                lineStyle: {
                  color: threshold.color,
                  type: 'dashed',
                  width: 1,
                },
              })),
            };
          }

          return chartSeries;
        }),
      };
    },
    [presentation, result],
  );

  const handleBlur = useCallback((event: React.FocusEvent<HTMLDivElement>) => {
    const nextTarget = event.relatedTarget;

    if (!nextTarget || !event.currentTarget.contains(nextTarget)) {
      setActive(false);
    }
  }, []);

  return (
    <div
      className="size-full"
      onPointerEnter={() => setActive(true)}
      onPointerLeave={() => setActive(false)}
      onFocusCapture={() => setActive(true)}
      onBlurCapture={handleBlur}
    >
      <EChart option={option} toolbox={active || COARSE_POINTER} label={`${presentation.title} chart`} />
    </div>
  );
}
