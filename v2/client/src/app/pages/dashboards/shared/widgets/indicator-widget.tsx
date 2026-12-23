import { formatValue } from '@/app/pages/dashboards/shared/lib/format';
import { stateColor } from '@/app/pages/dashboards/shared/lib/status-colors';
import type { WidgetViewProps } from '@/app/pages/dashboards/shared/widgets/types';
import { cn } from '@/app/shared/utils/cn';
import { formatRelative } from '@/app/shared/utils/time/format-date';

const STATUS_PALETTE = [
  'var(--chart-2)',
  'var(--chart-4)',
  'var(--chart-1)',
  'var(--chart-5)',
  'var(--chart-3)',
];

/** A stable colour per text status, so "Running" is always the same colour. */
function statusColor(status: string) {
  let hash = 0;

  for (const char of status) {
    hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  }

  return STATUS_PALETTE[hash % STATUS_PALETTE.length] ?? 'var(--chart-1)';
}

/** A status lamp per device. The text always states the status, so colour is never the only cue. */
export function IndicatorWidget({ presentation, result }: WidgetViewProps) {
  return (
    <ul className="scrollbar-subtle grid h-full content-center gap-2 overflow-y-auto sm:grid-cols-[repeat(auto-fill,minmax(9rem,1fr))]">
      {result.values.map((item) => {
        const on = item.value === true;

        const off = item.value === false || item.value === null;

        const color =
          typeof item.value === 'string'
            ? (stateColor(item.value) ?? statusColor(item.value))
            : presentation.color || 'var(--chart-2)';

        return (
          <li
            key={item.device_id ?? 'all'}
            className="bg-muted/30 flex min-w-0 items-center gap-2.5 rounded-lg border px-2.5 py-1.5"
            style={off ? undefined : { borderColor: `color-mix(in oklab, ${color} 35%, var(--border))` }}
          >
            <span className="relative flex size-3.5 shrink-0" aria-hidden="true">
              {on && (
                <span
                  className="absolute inset-0 rounded-full opacity-60 motion-safe:animate-ping"
                  style={{ background: color, animationDuration: '2s' }}
                />
              )}
              <span
                className={cn('relative size-3.5 rounded-full', off && 'bg-muted-foreground/30')}
                style={
                  off
                    ? undefined
                    : {
                        background: color,
                        boxShadow: `0 0 0 3px color-mix(in oklab, ${color} 22%, transparent), 0 0 10px color-mix(in oklab, ${color} 55%, transparent)`,
                      }
                }
              />
            </span>
            <div className="min-w-0">
              <p className={cn('truncate text-sm font-medium', on && 'text-foreground')}>
                {formatValue(item.value, result.metric, presentation)}
              </p>
              <p className="text-muted-foreground truncate text-xs">
                {item.device_name ?? (item.t ? `Updated ${formatRelative(item.t)}` : result.metric?.label)}
              </p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
