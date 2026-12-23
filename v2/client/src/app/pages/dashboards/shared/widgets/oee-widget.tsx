import { formatPercent } from '@/app/pages/activity/shared/lib/format';
import { useWidgetActivities } from '@/app/pages/dashboards/shared/hooks/use-widget-activities';
import { AMBER, GREEN, RED } from '@/app/pages/dashboards/shared/lib/status-colors';
import { RuleState } from '@/app/pages/dashboards/shared/widgets/rule-state';
import type { WidgetViewProps } from '@/app/pages/dashboards/shared/widgets/types';

const RADIUS = 42;

const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

function colorFor(value: number) {
  if (value >= 0.85) {
    return GREEN;
  }

  return value >= 0.6 ? AMBER : RED;
}

const mean = (values: (number | null)[]) => {
  const known = values.filter((value): value is number => value !== null);

  return known.length > 0 ? known.reduce((sum, value) => sum + value, 0) / known.length : null;
};

/** OEE as a ring; the mean across devices when there are several. */
export function OeeWidget({ result }: WidgetViewProps) {
  const { rows, isPending, error } = useWidgetActivities(result);

  const ruled = rows.filter((row) => row.activity.has_rule);

  if (isPending || error || ruled.length === 0) {
    return <RuleState isPending={isPending} error={error} />;
  }

  const oee = mean(ruled.map((row) => row.activity.oee.oee));

  // The three parts say which one to work on.
  const parts = (['availability', 'performance', 'quality'] as const).map((key) => ({
    key,
    value: mean(ruled.map((row) => row.activity.oee[key])),
  }));

  return (
    <div className="flex h-full flex-col items-center justify-center gap-2">
      <div className="relative aspect-square max-h-40 min-h-20 flex-1">
        <svg viewBox="0 0 100 100" className="size-full -rotate-90" aria-hidden="true">
          <circle cx="50" cy="50" r={RADIUS} fill="none" strokeWidth="9" className="stroke-muted" />
          {oee !== null && (
            <circle
              cx="50"
              cy="50"
              r={RADIUS}
              fill="none"
              strokeWidth="9"
              strokeLinecap="round"
              stroke={colorFor(oee)}
              strokeDasharray={`${Math.min(1, oee) * CIRCUMFERENCE} ${CIRCUMFERENCE}`}
            />
          )}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-2xl font-semibold tabular-nums">{formatPercent(oee)}</span>
          <span className="text-muted-foreground text-xs">OEE</span>
        </div>
      </div>
      <dl className="flex shrink-0 gap-4 text-center text-xs">
        {parts.map((part) => (
          <div key={part.key}>
            <dt className="text-muted-foreground capitalize">{part.key}</dt>
            <dd className="font-semibold tabular-nums">{formatPercent(part.value)}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
