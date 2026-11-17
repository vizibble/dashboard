import { useId } from 'react';

import { formatValue, formatValueParts } from '@/app/pages/dashboards/shared/lib/format';
import { fillColor } from '@/app/pages/dashboards/shared/widgets/scale';
import type { WidgetViewProps } from '@/app/pages/dashboards/shared/widgets/types';
import { DeltaBadge, ValueText } from '@/app/pages/dashboards/shared/widgets/value-text';

const WIDTH = 200;

const HEIGHT = 48;

/** The sparkline as an SVG path, scaled to the readings' own range. */
function sparkline(values: readonly number[]) {
  const low = Math.min(...values);

  const span = Math.max(...values) - low || 1;

  const step = values.length > 1 ? WIDTH / (values.length - 1) : 0;

  const points = values.map(
    (value, index) => [index * step, HEIGHT - ((value - low) / span) * (HEIGHT - 4) - 2] as const,
  );

  const line = points
    .map(([x, y], index) => `${index === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`)
    .join(' ');

  return { line, area: `${line} L${WIDTH},${HEIGHT} L0,${HEIGHT} Z` };
}

/** The latest value in large type, its change over the period, and a sparkline of the readings. */
export function StatWidget({ presentation, result }: WidgetViewProps) {
  const gradientId = useId();

  const values = (result.series[0]?.points ?? [])
    .map((point) => point.value)
    .filter((value): value is number => typeof value === 'number');

  const latest = values.at(-1) ?? null;

  const first = values[0] ?? null;

  const delta = latest !== null && first !== null && values.length > 1 ? latest - first : null;

  const color = fillColor(latest, presentation);

  const path = values.length > 1 ? sparkline(values) : null;

  const { text, unit } = formatValueParts(latest, result.metric, presentation);

  return (
    <div className="@container flex h-full flex-col justify-between gap-2">
      <div className="flex items-start justify-between gap-3">
        <ValueText text={text} unit={unit} color={color} size="lg" />
        {delta !== null && (
          <DeltaBadge delta={delta} label={formatValue(Math.abs(delta), result.metric, presentation)} />
        )}
      </div>
      {path && (
        <div className="relative min-h-6 flex-1">
          <svg
            viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
            preserveAspectRatio="none"
            className="absolute inset-0 size-full overflow-visible"
            role="img"
            aria-label={`Trend of ${presentation.title} over the period`}
          >
            <defs>
              <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor={color} stopOpacity={0.3} />
                <stop offset="100%" stopColor={color} stopOpacity={0} />
              </linearGradient>
            </defs>
            <path d={path.area} fill={`url(#${gradientId})`} />
            <path
              d={path.line}
              fill="none"
              stroke={color}
              strokeWidth={2}
              strokeLinejoin="round"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
        </div>
      )}
    </div>
  );
}
