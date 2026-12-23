import { STATE_COLORS, STATE_LABELS } from '@/app/pages/activity/shared/lib/format';
import { useWidgetActivities } from '@/app/pages/dashboards/shared/hooks/use-widget-activities';
import { RuleState } from '@/app/pages/dashboards/shared/widgets/rule-state';
import type { WidgetViewProps } from '@/app/pages/dashboards/shared/widgets/types';
import { cn } from '@/app/shared/utils/cn';

const ORDER = ['idle', 'off', 'running'];

/** Each machine's state at the end of the period, which is now for a live dashboard. */
export function StatusWidget({ result }: WidgetViewProps) {
  const clock = new Intl.DateTimeFormat('en-IN', {
    timeZone: result.range.timezone,
    hour: 'numeric',
    minute: '2-digit',
  });

  const { rows, isPending, error } = useWidgetActivities(result);

  const machines = rows
    .flatMap(({ device, activity }) => {
      const last = activity.periods.at(-1);

      return activity.has_rule && last ? [{ device, last }] : [];
    })
    .sort((a, b) => ORDER.indexOf(a.last.state) - ORDER.indexOf(b.last.state));

  if (isPending || error || machines.length === 0) {
    return <RuleState isPending={isPending} error={error} />;
  }

  return (
    <ul className="scrollbar-subtle flex h-full flex-col divide-y overflow-y-auto">
      {machines.map(({ device, last }) => (
        <li key={device.id} className="flex items-center justify-between gap-3 py-1.5 text-sm">
          <span className="flex min-w-0 items-center gap-2">
            <span
              aria-hidden="true"
              className={cn('size-2.5 shrink-0 rounded-full', STATE_COLORS[last.state])}
            />
            <span className="truncate">{device.name}</span>
          </span>
          <span className="text-muted-foreground shrink-0 text-xs">
            <span className="text-foreground font-medium">{STATE_LABELS[last.state]}</span> since{' '}
            {clock.format(last.from)}
          </span>
        </li>
      ))}
    </ul>
  );
}
