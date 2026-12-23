import { formatDuration } from '@/app/pages/activity/shared/lib/format';
import { formatValue } from '@/app/pages/dashboards/shared/lib/format';
import { stateColor } from '@/app/pages/dashboards/shared/lib/status-colors';
import type { AnalyticsResult } from '@/app/pages/dashboards/shared/types';
import type { WidgetViewProps } from '@/app/pages/dashboards/shared/widgets/types';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/app/shared/components/ui/tooltip';
import { formatTimestamp } from '@/app/shared/utils/time/format-date';

type SeriesPoint = AnalyticsResult['series'][number]['points'][number];

const PALETTE = ['var(--chart-1)', 'var(--chart-3)', 'var(--chart-2)', 'var(--chart-4)', 'var(--chart-5)'];

/**
 * Only the readings where the state changes. A machine reporting "Running" every second for a
 * day is one segment, not 86,400 elements with a tooltip each.
 */
function stateChanges(points: readonly SeriesPoint[]) {
  const changes: SeriesPoint[] = [];

  for (const point of points) {
    if (point.value !== null && point.value !== changes.at(-1)?.value) {
      changes.push(point);
    }
  }

  return changes;
}

/**
 * One row per device. A reported state lasts until the next reading. After the last
 * reading nothing is drawn, because we don't know how long the state lasted.
 */
export function StateWidget({ presentation, result }: WidgetViewProps) {
  const from = result.range.from.getTime();

  const span = result.range.to.getTime() - from || 1;

  const tz = result.range.timezone;

  const colorFor = (() => {
    const seen = new Map<string, string>();

    return (value: string | number | boolean | null) => {
      if (value === true && presentation.color) {
        return presentation.color;
      }
      const meant = stateColor(value);

      if (meant) {
        return meant;
      }
      const key = String(value);

      const known = seen.get(key);

      if (known) {
        return known;
      }
      const color = PALETTE[seen.size % PALETTE.length] ?? 'var(--chart-1)';

      seen.set(key, color);

      return color;
    };
  })();

  const legend = new Map<string, { color: string; ms: number }>();

  const rows = result.series.map((series) => {
    const points = stateChanges(series.points);

    const segments = points.map((point, index) => {
      const next = points[index + 1];

      const start = Math.max(0, (point.t.getTime() - from) / span);

      const end = next ? Math.min(1, (next.t.getTime() - from) / span) : start + 0.004;

      const label = formatValue(point.value, result.metric, presentation);

      const color = colorFor(point.value);

      const ms = next ? Math.max(0, (end - start) * span) : 0;

      const entry = legend.get(label) ?? { color, ms: 0 };

      legend.set(label, { color, ms: entry.ms + ms });

      return { point, next, start, end, label, color, ms };
    });

    return { series, segments };
  });

  const total = [...legend.values()].reduce((sum, entry) => sum + entry.ms, 0) || 1;

  const named = result.series.length > 1;

  const ticks = [0, 0.5, 1].map((share) => new Date(from + share * span));

  return (
    <div className="flex h-full flex-col gap-3">
      <div className="scrollbar-subtle flex min-h-0 flex-1 flex-col justify-center gap-2.5 overflow-y-auto">
        {rows.map(({ series, segments }) => (
          <div key={series.device_id ?? 'all'} className="flex min-w-0 items-center gap-3">
            {named && (
              <p
                className="text-muted-foreground w-24 shrink-0 truncate text-xs font-medium"
                title={series.device_name ?? undefined}
              >
                {series.device_name}
              </p>
            )}
            <div className="bg-muted relative h-5 flex-1 overflow-hidden rounded-md">
              {segments.map(({ point, next, start, end, label, color, ms }) => (
                <Tooltip key={point.t.getTime()}>
                  <TooltipTrigger asChild>
                    <span
                      className="border-background absolute inset-y-0 border-r transition-opacity hover:opacity-80"
                      style={{
                        left: `${start * 100}%`,
                        width: `${Math.max(0.3, (end - start) * 100)}%`,
                        background: color,
                      }}
                    />
                  </TooltipTrigger>
                  <TooltipContent>
                    <span className="font-medium">{label}</span>
                    {next ? ` · ${formatDuration(ms / 1000)}` : ''}
                    <br />
                    {formatTimestamp(point.t, tz)}
                    {next ? ` – ${formatTimestamp(next.t, tz)}` : ' (last reading)'}
                  </TooltipContent>
                </Tooltip>
              ))}
            </div>
          </div>
        ))}
        <div
          className={`text-muted-foreground flex justify-between text-[11px] tabular-nums ${named ? 'pl-27' : ''}`}
        >
          {ticks.map((tick) => (
            <span key={tick.getTime()}>{formatTimestamp(tick, tz, span > 86_400_000)}</span>
          ))}
        </div>
      </div>
      {presentation.show_legend && legend.size > 0 && (
        <ul className="text-muted-foreground flex flex-wrap gap-x-4 gap-y-1 text-xs">
          {[...legend].map(([label, { color, ms }]) => (
            <li key={label} className="flex items-center gap-1.5">
              <span aria-hidden="true" className="size-2.5 rounded-sm" style={{ background: color }} />
              <span className="text-foreground">{label}</span>
              <span className="tabular-nums">{Math.round((ms / total) * 100)}%</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
