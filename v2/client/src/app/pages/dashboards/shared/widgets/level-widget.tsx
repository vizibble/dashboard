import { formatValue, formatValueParts } from '@/app/pages/dashboards/shared/lib/format';
import {
  fillColor,
  fillFraction,
  thresholdMarks,
  valueRange,
} from '@/app/pages/dashboards/shared/widgets/scale';
import type { WidgetViewProps } from '@/app/pages/dashboards/shared/widgets/types';
import { ValueText } from '@/app/pages/dashboards/shared/widgets/value-text';

/** Two wave periods side by side, so sliding left by half loops seamlessly. */
const WAVE_PATH = 'M0 6 Q12.5 0 25 6 T50 6 T75 6 T100 6 V12 H0 Z';

/** A vessel filled to the reading's share of the range, e.g. a tank, silo or humidity level. */
export function LevelWidget({ presentation, result }: WidgetViewProps) {
  const reading = result.values[0]?.value;

  const value = typeof reading === 'number' ? reading : null;

  const range = valueRange(presentation);

  const fraction = value === null ? 0 : fillFraction(value, range);

  const color = fillColor(value, presentation);

  const { text, unit } = formatValueParts(value, result.metric, presentation);

  const percent = value === null ? '—' : `${Math.round(fraction * 100)}%`;

  return (
    <div
      className="@container flex h-full items-center justify-center gap-5"
      role="img"
      aria-label={`${presentation.title}: ${formatValue(value, result.metric, presentation)} (${percent} of range)`}
    >
      <div className="bg-muted/50 ring-border relative h-full max-h-56 w-20 shrink-0 overflow-hidden rounded-2xl ring-2 ring-inset">
        <div
          className="absolute inset-x-0 bottom-0 transition-[height] duration-700 ease-out motion-reduce:transition-none"
          style={{
            height: `${fraction * 100}%`,
            background: `linear-gradient(to bottom, color-mix(in oklab, ${color} 80%, transparent), ${color})`,
          }}
        >
          {fraction > 0 && fraction < 1 && (
            <svg
              viewBox="0 0 50 12"
              preserveAspectRatio="none"
              aria-hidden="true"
              className="animate-widget-wave absolute bottom-[calc(100%-1px)] left-0 h-2.5 w-[200%]"
            >
              <path d={WAVE_PATH} fill={`color-mix(in oklab, ${color} 80%, transparent)`} />
            </svg>
          )}
        </div>
        {/* Glass highlight */}
        <div className="pointer-events-none absolute inset-y-2 left-1.5 w-1.5 rounded-full bg-white/25" />
        {thresholdMarks(presentation, range).map((mark) => (
          <span
            key={mark.value}
            className="absolute right-0 h-0.5 w-3 rounded-l-full"
            style={{ bottom: `${mark.at * 100}%`, background: mark.color }}
            aria-hidden="true"
          />
        ))}
        <span className="text-foreground absolute inset-0 flex items-center justify-center text-sm font-semibold tabular-nums drop-shadow-[0_1px_1px_var(--card)]">
          {percent}
        </span>
      </div>
      <div className="min-w-0 space-y-1.5">
        <ValueText text={text} unit={unit} color={value === null ? null : color} size="lg" />
        <p className="text-muted-foreground text-xs tabular-nums">
          {formatValue(range.min, result.metric, presentation)} –{' '}
          {formatValue(range.max, result.metric, presentation)}
        </p>
      </div>
    </div>
  );
}
