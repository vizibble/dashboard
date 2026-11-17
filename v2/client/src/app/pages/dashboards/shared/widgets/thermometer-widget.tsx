import { formatValue, formatValueParts } from '@/app/pages/dashboards/shared/lib/format';
import {
  fillColor,
  fillFraction,
  thresholdMarks,
  valueRange,
} from '@/app/pages/dashboards/shared/widgets/scale';
import type { WidgetViewProps } from '@/app/pages/dashboards/shared/widgets/types';
import { ValueText } from '@/app/pages/dashboards/shared/widgets/value-text';

const SCALE_STEPS = 4;

/** A liquid column against a scale, read like a thermometer. With no reading the column is empty. */
export function ThermometerWidget({ presentation, result }: WidgetViewProps) {
  const reading = result.values[0]?.value;

  const value = typeof reading === 'number' ? reading : null;

  const range = valueRange(presentation);

  const fraction = value === null ? 0 : fillFraction(value, range);

  const color = fillColor(value, presentation);

  const { text, unit } = formatValueParts(value, result.metric, presentation);

  const ticks = Array.from({ length: SCALE_STEPS + 1 }, (_, index) => {
    const at = index / SCALE_STEPS;

    return {
      at,
      label: formatValue(range.min + at * (range.max - range.min), result.metric, presentation, {
        withUnit: false,
      }),
    };
  });

  return (
    <div
      className="@container flex h-full items-center justify-center gap-5"
      role="img"
      aria-label={`${presentation.title}: ${formatValue(value, result.metric, presentation)}`}
    >
      <div className="flex h-full max-h-60 items-stretch gap-1.5 py-1">
        {/* Scale */}
        <div className="relative w-8 pb-8">
          <div className="relative h-full">
            {ticks.map((tick) => (
              <span
                key={tick.at}
                className="text-muted-foreground absolute right-0 flex translate-y-1/2 items-center gap-1 text-[10px] leading-none tabular-nums"
                style={{ bottom: `${tick.at * 100}%` }}
              >
                {tick.label}
                <span className="bg-border h-px w-1.5" />
              </span>
            ))}
          </div>
        </div>
        <div className="flex flex-col items-center">
          {/* Tube */}
          <div className="bg-muted ring-border relative w-4 flex-1 overflow-hidden rounded-t-full ring-1 ring-inset">
            <div
              className="absolute inset-x-0 bottom-0 transition-[height] duration-700 ease-out motion-reduce:transition-none"
              style={{ height: `calc(${fraction * 100}% + 6px)`, background: color }}
            />
            {thresholdMarks(presentation, range).map((mark) => (
              <span
                key={mark.value}
                className="absolute inset-x-0 h-0.5"
                style={{ bottom: `${mark.at * 100}%`, background: mark.color }}
                aria-hidden="true"
              />
            ))}
            <span className="pointer-events-none absolute inset-y-1.5 left-1 w-0.5 rounded-full bg-white/35" />
          </div>
          {/* Bulb */}
          <div
            className="ring-muted relative -mt-1.5 size-8 shrink-0 rounded-full ring-4"
            style={{ background: value === null ? 'var(--muted)' : color }}
            aria-hidden="true"
          >
            <span className="absolute top-1.5 left-2 size-2 rounded-full bg-white/35" />
          </div>
        </div>
      </div>
      <ValueText text={text} unit={unit} color={value === null ? null : color} size="lg" />
    </div>
  );
}
