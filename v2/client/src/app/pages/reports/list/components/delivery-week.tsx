import { useState } from 'react';
import { Link } from 'react-router-dom';

import { useReportTimezone } from '@/app/pages/reports/shared/hooks/use-report-timezone';
import { weekOfDeliveries } from '@/app/pages/reports/shared/lib/deliveries';
import type { ReportSummary } from '@/app/pages/reports/shared/types';
import { cn } from '@/app/shared/utils/cn';
import { to12Hour } from '@/app/shared/utils/time/clock';

/** Reports shown per day before the rest are counted. */
const SHOWN = 3;

const dayFormatter = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', timeZone: 'UTC' });

/** What goes out over the next seven days. Hidden when nothing does. */
export function DeliveryWeek({ reports }: { reports: ReportSummary[] }) {
  const timezone = useReportTimezone();

  const [now] = useState(() => new Date());

  const week = weekOfDeliveries(reports, timezone, now);

  if (week.every((day) => day.reports.length === 0)) {
    return null;
  }

  return (
    <section aria-labelledby="delivery-week" className="surface p-4 sm:p-6">
      <h2 id="delivery-week" className="mb-4 text-base font-semibold tracking-tight">
        Next 7 days
      </h2>
      <ol className="grid gap-4 lg:grid-cols-7 lg:gap-2">
        {week.map(({ date, reports: sending }, index) => (
          <li
            key={date.toISOString()}
            className={cn(
              'grid grid-cols-[4rem_minmax(0,1fr)] gap-2 lg:block lg:min-h-36 lg:rounded-xl lg:p-3',
              index === 0 ? 'lg:bg-accent' : 'lg:bg-muted',
              sending.length === 0 && 'max-lg:hidden',
            )}
          >
            <p className={cn('text-sm font-medium', index === 0 && 'text-accent-foreground')}>
              {index === 0 ? 'Today' : dayFormatter.format(date)}
            </p>
            <ul className="space-y-2 lg:mt-3">
              {sending.slice(0, SHOWN).map((report) => (
                <li key={report.id}>
                  <Link
                    to={`/reports/${report.id}`}
                    className="focus-visible:ring-ring block rounded-sm hover:underline focus-visible:ring-2 focus-visible:outline-none"
                  >
                    <span className="text-muted-foreground block text-xs tabular-nums">
                      {to12Hour(report.send_time)}
                    </span>
                    <span className="line-clamp-2 text-sm wrap-break-word">{report.name}</span>
                  </Link>
                </li>
              ))}
              {sending.length > SHOWN && (
                <li className="text-muted-foreground text-xs">{sending.length - SHOWN} more</li>
              )}
            </ul>
          </li>
        ))}
      </ol>
    </section>
  );
}
