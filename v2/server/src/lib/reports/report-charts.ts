import { Resvg } from '@resvg/resvg-js';
import type { AnalyticsResult } from '@vizibble/shared/analytics';
import type { ReportChartType } from '@vizibble/shared/reports';
import * as echarts from 'echarts';

/** Hex versions of the app's --chart-1..5 tokens; emails and resvg can't read oklch. */
const SERIES_COLORS = ['#0f8a8f', '#7c6bd1', '#c99a1e', '#d8623b', '#a8487e'];

const TEXT = '#3b424a';

const MUTED = '#626a73';

const GRID = '#e2e6ea';

/** Drawn at 600x260 and rasterised at 2x so charts stay sharp on retina screens. */
const CHART_WIDTH = 600;

const CHART_HEIGHT = 260;

const SCALE = 2;

// resvg can't use web fonts. Alpine images install DejaVu (see server.Dockerfile); other
// systems fall back to Arial. REPORT_FONT_FAMILY overrides both.
const FONT_FAMILY =
  process.env.REPORT_FONT_FAMILY ?? (process.platform === 'linux' ? 'DejaVu Sans' : 'Arial');

type ChartInput = {
  type: ReportChartType;
  result: AnalyticsResult;
  timezone: string;
  color: string | null;
  decimals: number | null;
};

function axisFormatter(result: AnalyticsResult, timezone: string) {
  const span = result.range.to.getTime() - result.range.from.getTime();

  const options: Intl.DateTimeFormatOptions =
    span <= 36 * 3_600_000
      ? { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }
      : { day: 'numeric', month: 'short' };

  const format = new Intl.DateTimeFormat('en-GB', { ...options, timeZone: timezone });

  return (date: Date) => format.format(date);
}

/**
 * Category labels are pre-formatted in the report's timezone: an ECharts time axis would
 * format in the server's timezone instead.
 */
function chartOption({ type, result, timezone, color, decimals }: ChartInput): echarts.EChartsOption {
  const label = axisFormatter(result, timezone);

  // Sub-day buckets over several days would repeat each date; label only where the date changes.
  const times = (result.series[0]?.points ?? []).map((point, index, points) => {
    const text = label(point.t);

    const previous = points[index - 1];

    return previous && label(previous.t) === text ? '' : text;
  });

  const palette = color ? [color, ...SERIES_COLORS] : SERIES_COLORS;

  const unit = result.metric?.symbol ?? result.metric?.unit ?? '';

  const multiple = result.series.length > 1;

  return {
    animation: false,
    color: palette,
    textStyle: { fontFamily: FONT_FAMILY, color: TEXT },
    grid: { left: 8, right: 28, top: multiple ? 36 : 16, bottom: 8, containLabel: true },
    legend: multiple
      ? { top: 0, left: 0, itemWidth: 12, itemHeight: 8, textStyle: { color: MUTED, fontSize: 11 } }
      : undefined,
    xAxis: {
      type: 'category',
      data: times,
      boundaryGap: type === 'bar',
      axisLine: { lineStyle: { color: GRID } },
      axisTick: { show: false },
      axisLabel: { color: MUTED, fontSize: 11, hideOverlap: true, interval: 0 },
    },
    yAxis: {
      type: 'value',
      scale: type !== 'bar',
      splitLine: { lineStyle: { color: GRID } },
      axisLabel: {
        color: MUTED,
        fontSize: 11,
        formatter: (value: number) => `${formatNumber(value, decimals)}${unit ? ` ${unit}` : ''}`,
      },
    },
    series: result.series.map((series) => ({
      name: series.device_name ?? result.metric?.label ?? 'All devices',
      type: type === 'bar' ? 'bar' : 'line',
      data: series.points.map((point) => (typeof point.value === 'number' ? point.value : null)),
      showSymbol: false,
      connectNulls: false,
      lineStyle: { width: 2 },
      areaStyle: type === 'area' ? { opacity: 0.15 } : undefined,
      barMaxWidth: 18,
    })),
  };
}

function defaultDecimals(value: number) {
  const magnitude = Math.abs(value);

  if (magnitude >= 100) {
    return 0;
  }

  return magnitude >= 10 ? 1 : 2;
}

export function formatNumber(value: number, decimals: number | null) {
  const digits = decimals ?? defaultDecimals(value);

  return new Intl.NumberFormat('en-GB', { maximumFractionDigits: digits }).format(value);
}

/** A PNG of the chart, or null when there is nothing to draw. */
export function renderChartPng(input: ChartInput): Buffer | null {
  const hasData = input.result.series.some((series) =>
    series.points.some((point) => typeof point.value === 'number'),
  );

  if (!hasData) {
    return null;
  }

  const chart = echarts.init(null, null, {
    renderer: 'svg',
    ssr: true,
    width: CHART_WIDTH,
    height: CHART_HEIGHT,
  });

  try {
    chart.setOption(chartOption(input));
    const svg = chart.renderToSVGString();

    const png = new Resvg(svg, {
      fitTo: { mode: 'zoom', value: SCALE },
      background: '#ffffff',
      font: { loadSystemFonts: true, defaultFontFamily: FONT_FAMILY, sansSerifFamily: FONT_FAMILY },
    })
      .render()
      .asPng();

    return Buffer.from(png);
  } finally {
    chart.dispose();
  }
}
