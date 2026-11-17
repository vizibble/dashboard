import { useCallback, useMemo } from 'react';

import type { ChartTheme } from '@/app/pages/dashboards/shared/lib/chart-theme';
import { formatValue, formatValueParts } from '@/app/pages/dashboards/shared/lib/format';
import { EChart } from '@/app/pages/dashboards/shared/widgets/echart';
import type { WidgetViewProps } from '@/app/pages/dashboards/shared/widgets/types';

const SERIES_TOKENS = ['--chart-1', '--chart-2', '--chart-3', '--chart-4', '--chart-5'] as const;

type Slice = { key: string; name: string; value: number; share: number; index: number };

/** Each device's share of the total, with the total in the middle and a legend of values beside it. */
export function DonutWidget({ presentation, result }: WidgetViewProps) {
  const slices = useMemo(() => {
    // A slice can only show a positive amount; zero and negative readings are left out of the ring.
    const positive = result.values.flatMap((item, index) =>
      typeof item.value === 'number' && item.value > 0
        ? [
            {
              key: item.device_id ?? `all-${index}`,
              name: item.device_name ?? result.metric?.label ?? 'All devices',
              value: item.value,
            },
          ]
        : [],
    );

    const total = positive.reduce((sum, item) => sum + item.value, 0);

    return positive
      .sort((a, b) => b.value - a.value)
      .map((item, index): Slice => ({ ...item, share: total ? item.value / total : 0, index }));
  }, [result.values, result.metric]);

  const total = slices.reduce((sum, slice) => sum + slice.value, 0);

  const option = useCallback(
    (theme: ChartTheme) => ({
      animation: false,
      color: theme.series,
      tooltip: {
        trigger: 'item',
        confine: true,
        backgroundColor: theme.background,
        borderColor: theme.border,
        textStyle: { color: theme.text, fontSize: 12 },
        valueFormatter: (value: unknown) =>
          formatValue(typeof value === 'number' ? value : null, result.metric, presentation),
      },
      series: [
        {
          type: 'pie',
          radius: ['62%', '90%'],
          padAngle: slices.length > 1 ? 2 : 0,
          itemStyle: { borderRadius: 4 },
          label: { show: false },
          labelLine: { show: false },
          emphasis: { scale: true, scaleSize: 4 },
          data: slices.map((slice) => ({ name: slice.name, value: slice.value })),
        },
      ],
    }),
    [presentation, result.metric, slices],
  );

  const { text, unit } = formatValueParts(total, result.metric, presentation);

  return (
    <div className="@container flex h-full items-center gap-4">
      <div className="relative aspect-square h-full max-h-full max-w-full min-w-0 flex-1 @[22rem]:flex-none">
        <EChart
          option={option}
          label={`${presentation.title}: total ${formatValue(total, result.metric, presentation)}`}
        />
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-lg leading-none font-semibold tabular-nums">{text}</span>
          <span className="text-muted-foreground mt-0.5 text-[10px] tracking-wide uppercase">
            {unit ?? 'Total'}
          </span>
        </div>
      </div>
      {presentation.show_legend && (
        <ul className="scrollbar-subtle hidden min-w-0 flex-1 space-y-1 overflow-y-auto text-xs @[22rem]:block">
          {slices.map((slice) => (
            <li key={slice.key} className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className="size-2 shrink-0 rounded-full"
                style={{ background: `var(${SERIES_TOKENS[slice.index % SERIES_TOKENS.length]})` }}
              />
              <span className="text-muted-foreground min-w-0 flex-1 truncate">{slice.name}</span>
              <span className="shrink-0 font-medium tabular-nums">
                {formatValue(slice.value, result.metric, presentation)}
              </span>
              <span className="text-muted-foreground w-10 shrink-0 text-right tabular-nums">
                {Math.round(slice.share * 100)}%
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
