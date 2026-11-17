import { formatValue } from '@/app/pages/dashboards/shared/lib/format';
import {
  fillColor,
  fillFraction,
  thresholdMarks,
  valueRange,
} from '@/app/pages/dashboards/shared/widgets/scale';
import type { WidgetViewProps } from '@/app/pages/dashboards/shared/widgets/types';

/** One horizontal bar per device with the number beside it: quick to compare at a glance. */
export function LinearWidget({ presentation, result }: WidgetViewProps) {
  const range = valueRange(presentation);

  const marks = thresholdMarks(presentation, range);

  return (
    <div className="flex h-full flex-col gap-2">
      <ul className="scrollbar-subtle flex min-h-0 flex-1 flex-col justify-center gap-3 overflow-y-auto py-1">
        {result.values.map((item) => {
          const value = typeof item.value === 'number' ? item.value : null;

          const color = fillColor(value, presentation);

          const label = formatValue(value, result.metric, presentation);

          return (
            <li key={item.device_id ?? 'all'} className="min-w-0 space-y-1">
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="text-muted-foreground truncate">
                  {item.device_name ?? result.metric?.label}
                </span>
                <span
                  className="shrink-0 font-semibold tabular-nums"
                  style={{ color: value === null ? undefined : color }}
                >
                  {label}
                </span>
              </div>
              <div
                className="bg-muted relative h-3 overflow-hidden rounded-full"
                role="img"
                aria-label={`${item.device_name ?? presentation.title}: ${label}`}
              >
                <div
                  className="h-full rounded-full transition-[width] duration-700 ease-out motion-reduce:transition-none"
                  style={{
                    width: `${value === null ? 0 : fillFraction(value, range) * 100}%`,
                    background: color,
                  }}
                />
                {marks.map((mark) => (
                  <span
                    key={mark.value}
                    className="bg-background absolute inset-y-0 w-0.5"
                    style={{ left: `${mark.at * 100}%` }}
                    aria-hidden="true"
                  />
                ))}
              </div>
            </li>
          );
        })}
      </ul>
      <div className="text-muted-foreground flex justify-between text-[10px] tabular-nums">
        <span>{formatValue(range.min, result.metric, presentation)}</span>
        <span>{formatValue(range.max, result.metric, presentation)}</span>
      </div>
    </div>
  );
}
