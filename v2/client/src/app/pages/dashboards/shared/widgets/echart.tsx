import { BarChart, GaugeChart, LineChart, PieChart } from 'echarts/charts';
import {
  DataZoomComponent,
  GridComponent,
  LegendComponent,
  MarkLineComponent,
  ToolboxComponent,
  TooltipComponent,
} from 'echarts/components';
import * as echarts from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';
import { useEffect, useRef, useState } from 'react';

import { readChartTheme, type ChartTheme } from '@/app/pages/dashboards/shared/lib/chart-theme';

// Only the pieces the dashboard uses, to keep the bundle small.
echarts.use([
  LineChart,
  BarChart,
  GaugeChart,
  PieChart,
  GridComponent,
  TooltipComponent,
  LegendComponent,
  MarkLineComponent,
  ToolboxComponent,
  DataZoomComponent,
  CanvasRenderer,
]);

type EChartsOption = echarts.EChartsCoreOption;

/** Follows the app's light/dark class so charts re-theme with the rest of the UI. */
function useChartTheme() {
  const [theme, setTheme] = useState<ChartTheme>(readChartTheme);

  useEffect(() => {
    const observer = new MutationObserver(() => setTheme(readChartTheme()));

    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });

    return () => observer.disconnect();
  }, []);

  return theme;
}

type EChartProps = {
  option: (theme: ChartTheme) => EChartsOption;
  label: string;
  /** Shows the toolbox without rebuilding the chart, so hovering never replays animations. */
  toolbox?: boolean;
};

/** Canvas chart that fills its parent and resizes with it. */
export function EChart({ option, label, toolbox }: EChartProps) {
  const ref = useRef<HTMLDivElement>(null);

  const chartRef = useRef<echarts.ECharts | null>(null);

  const theme = useChartTheme();

  useEffect(() => {
    if (!ref.current) {
      return;
    }
    const chart = echarts.init(ref.current, undefined, { renderer: 'canvas' });

    chartRef.current = chart;
    // Resize on the next frame, not inside the observer callback, so the layout change
    // doesn't re-trigger observation in the same frame ("ResizeObserver loop" error).
    let frame = 0;

    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => chart.resize());
    });

    observer.observe(ref.current);

    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      chart.dispose();
      chartRef.current = null;
    };
  }, []);

  useEffect(() => {
    const chart = chartRef.current;

    if (!chart) {
      return;
    }
    // Merge so a refresh only swaps the data; series are replaced so removed ones disappear.
    // The user's zoom window is carried across in case an option resets it.
    const zoom = zoomWindow(chart);

    chart.setOption(option(theme), { replaceMerge: ['series'], lazyUpdate: true });
    if (zoom) {
      chart.dispatchAction({ type: 'dataZoom', ...zoom });
    }
  }, [option, theme]);

  useEffect(() => {
    if (toolbox !== undefined) {
      chartRef.current?.setOption({ toolbox: { show: toolbox } }, { lazyUpdate: true });
    }
  }, [toolbox, option]);

  return <div ref={ref} role="img" aria-label={label} className="size-full min-h-0" />;
}

type ZoomState = { start?: number; end?: number };

function zoomWindow(chart: echarts.ECharts) {
  const zooms = (chart.getOption()?.dataZoom ?? []) as ZoomState[];

  const zoomed = zooms.find((zoom) => (zoom.start ?? 0) > 0 || (zoom.end ?? 100) < 100);

  return zoomed ? { start: zoomed.start, end: zoomed.end } : null;
}
