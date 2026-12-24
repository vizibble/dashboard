import type { Activity } from '@vizibble/shared/activity';

import { formatDuration, STATE_COLORS, STATE_LABELS } from '@/app/pages/activity/shared/lib/format';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/app/shared/components/ui/tooltip';
import { formatTimestamp } from '@/app/shared/utils/time/format-date';

export type DetectedStop = Activity['stops'][number];

/** The detected idle stop a period falls in. Only idle time gets a reason: off is not lost time. */
function stopFor(activity: Activity, period: Activity['periods'][number]) {
  return activity.stops.find(
    (item) =>
      item.state === 'idle' &&
      item.from.getTime() < period.to.getTime() &&
      item.to.getTime() > period.from.getTime(),
  );
}

/**
 * Running / idle / off over the period. Hover a block for its times and stop reason; click an
 * idle block to say why it stood idle.
 */
export function Timeline({
  activity,
  timezone,
  onStop,
  showAxis = true,
}: {
  activity: Activity;
  timezone?: string;
  onStop?: (stop: DetectedStop) => void;
  showAxis?: boolean;
}) {
  const total = activity.to.getTime() - activity.from.getTime() || 1;

  return (
    <div className="space-y-1.5">
      <div
        className="bg-muted/60 flex h-8 overflow-hidden rounded-lg"
        aria-label="Running, idle and off over time"
      >
        {activity.periods.map((period) => {
          const detected = period.state === 'idle' ? stopFor(activity, period) : undefined;

          const seconds = (period.to.getTime() - period.from.getTime()) / 1000;

          const clickable = Boolean(detected && onStop);

          return (
            <Tooltip key={period.from.toISOString()}>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  disabled={!clickable}
                  onClick={() => detected && onStop?.(detected)}
                  aria-label={`${STATE_LABELS[period.state]} ${formatTimestamp(period.from, timezone)}`}
                  className={`${STATE_COLORS[period.state]} relative h-full border-r border-white/40 last:border-r-0 enabled:cursor-pointer enabled:hover:brightness-110 disabled:cursor-default`}
                  style={{ width: `${(seconds * 1000 * 100) / total}%` }}
                >
                  {detected && !detected.stop && (
                    <span aria-hidden="true" className="absolute inset-x-0 top-0 h-1 bg-white/70" />
                  )}
                </button>
              </TooltipTrigger>
              <TooltipContent className="space-y-0.5">
                <div className="font-medium">
                  {STATE_LABELS[period.state]} · {formatDuration(seconds)}
                </div>
                <div>
                  {formatTimestamp(period.from, timezone)} – {formatTimestamp(period.to, timezone, false)}
                </div>
                {detected &&
                  (detected.stop ? (
                    <>
                      {detected.stop.values.map(({ key, label, value }) => (
                        <div key={key}>
                          {label}: {value}
                        </div>
                      ))}
                      {detected.stop.note && <div>{detected.stop.note}</div>}
                    </>
                  ) : (
                    <div>No reason yet{onStop ? ' · click to add one' : ''}</div>
                  ))}
              </TooltipContent>
            </Tooltip>
          );
        })}
      </div>
      {showAxis && (
        <div className="text-muted-foreground flex flex-wrap justify-between gap-x-4 text-xs">
          <span>{formatTimestamp(activity.from, timezone)}</span>
          <span className="flex gap-3">
            {(['running', 'idle', 'off'] as const).map((state) => (
              <span key={state} className="flex items-center gap-1.5">
                <span aria-hidden="true" className={`size-2 rounded-sm ${STATE_COLORS[state]}`} />
                {STATE_LABELS[state]}
              </span>
            ))}
          </span>
          <span>{formatTimestamp(activity.to, timezone)}</span>
        </div>
      )}
    </div>
  );
}
