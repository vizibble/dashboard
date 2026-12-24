import type { Activity } from '@vizibble/shared/activity';

import { STATE_COLORS } from '@/app/pages/activity/shared/lib/format';

/** Today's running and stops as a thin line. The drawer has the one with times and reasons. */
export function DayStrip({ activity }: { activity: Activity }) {
  return (
    <div aria-hidden="true" className="bg-muted-foreground/30 relative flex h-1.5">
      {activity.periods.map((period) => (
        <span
          key={period.from.toISOString()}
          className={STATE_COLORS[period.state]}
          style={{ flex: `${period.to.getTime() - period.from.getTime()} 0 0` }}
        />
      ))}
    </div>
  );
}
