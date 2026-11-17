import { formatValue, formatValueParts } from '@/app/pages/dashboards/shared/lib/format';
import {
  fillColor,
  fillFraction,
  thresholdMarks,
  valueRange,
} from '@/app/pages/dashboards/shared/widgets/scale';
import type { WidgetViewProps } from '@/app/pages/dashboards/shared/widgets/types';

const SIZE = 120;

const STROKE = 11;

const RADIUS = (SIZE - STROKE) / 2 - 4;

/** A point on the ring, measured clockwise from 12 o'clock. */
function onRing(fraction: number, radius: number) {
  const angle = fraction * 2 * Math.PI - Math.PI / 2;

  return { x: SIZE / 2 + radius * Math.cos(angle), y: SIZE / 2 + radius * Math.sin(angle) };
}

/** A ring that fills clockwise to the reading's share of the range, with the value at its centre. */
export function RadialWidget({ presentation, result }: WidgetViewProps) {
  const reading = result.values[0]?.value;

  const value = typeof reading === 'number' ? reading : null;

  const range = valueRange(presentation);

  const fraction = value === null ? 0 : fillFraction(value, range);

  const color = fillColor(value, presentation);

  const { text, unit } = formatValueParts(value, result.metric, presentation);

  const percent = value === null ? '—' : `${Math.round(fraction * 100)}%`;

  return (
    <div className="flex h-full items-center justify-center">
      <svg
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        className="aspect-square h-full max-h-full max-w-full"
        role="img"
        aria-label={`${presentation.title}: ${formatValue(value, result.metric, presentation)} (${percent} of range)`}
      >
        <circle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={RADIUS}
          fill="none"
          stroke="var(--muted)"
          strokeWidth={STROKE}
        />
        {fraction > 0 && (
          <circle
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={RADIUS}
            fill="none"
            stroke={color}
            strokeWidth={STROKE}
            strokeLinecap="round"
            pathLength={100}
            strokeDasharray={`${fraction * 100} 100`}
            transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}
            className="transition-[stroke-dasharray] duration-700 ease-out"
          />
        )}
        {thresholdMarks(presentation, range).map((mark) => {
          const inner = onRing(mark.at, RADIUS + STROKE / 2 + 1);

          const outer = onRing(mark.at, RADIUS + STROKE / 2 + 4);

          return (
            <line
              key={mark.value}
              x1={inner.x}
              y1={inner.y}
              x2={outer.x}
              y2={outer.y}
              stroke={mark.color}
              strokeWidth={2}
              strokeLinecap="round"
            />
          );
        })}
        <text
          x="50%"
          y={unit ? '48%' : '52%'}
          textAnchor="middle"
          dominantBaseline="middle"
          className="fill-foreground font-semibold tabular-nums"
          style={{ fontSize: text.length > 6 ? 16 : 21 }}
        >
          {text}
        </text>
        <text
          x="50%"
          y={unit ? '64%' : '68%'}
          textAnchor="middle"
          dominantBaseline="middle"
          className="fill-muted-foreground tabular-nums"
          style={{ fontSize: 9 }}
        >
          {unit ? `${unit} · ${percent}` : percent}
        </text>
      </svg>
    </div>
  );
}
