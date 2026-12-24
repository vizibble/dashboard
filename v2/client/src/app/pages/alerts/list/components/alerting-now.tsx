import { Link } from 'react-router-dom';

import { AlertRowActions } from '@/app/pages/alerts/list/components/alert-row-actions';
import { useAlertDialogs } from '@/app/pages/alerts/shared/hooks/use-alert-actions';
import { alertCondition } from '@/app/pages/alerts/shared/lib/labels';
import type { AlertSummary } from '@/app/pages/alerts/shared/types';
import { Button } from '@/app/shared/components/ui/button';
import { formatRelative } from '@/app/shared/utils/time/format-date';

/** Alerts with devices past their limit right now, ahead of everything that is fine. */
export function AlertingNow({ alerts }: { alerts: AlertSummary[] }) {
  const { openHistory } = useAlertDialogs();

  return (
    <section aria-labelledby="alerting-now">
      <h2 id="alerting-now" className="mb-3 text-base font-semibold tracking-tight">
        Alerting now
      </h2>
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,20rem),1fr))] gap-4">
        {alerts.map((alert) => (
          <li
            key={alert.id}
            className="flex flex-col rounded-[1.25rem] bg-(--status-critical-bg) p-5 text-(--status-critical-fg)"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <Link
                  to={`/alerts/${alert.id}`}
                  className="focus-visible:ring-ring rounded-sm font-medium wrap-break-word hover:underline focus-visible:ring-2 focus-visible:outline-none"
                >
                  {alert.name}
                </Link>
                <p className="mt-1 text-sm">{alertCondition(alert)}</p>
              </div>
              <AlertRowActions alert={alert} />
            </div>
            <div className="mt-auto flex flex-wrap items-end justify-between gap-3 pt-6">
              <div>
                <p className="flex items-baseline gap-2">
                  <span className="text-4xl leading-none font-light tabular-nums">{alert.firing_count}</span>
                  <span className="text-sm">{alert.firing_count === 1 ? 'device' : 'devices'}</span>
                </p>
                {alert.last_triggered_at && (
                  <p className="mt-2 text-xs">{formatRelative(alert.last_triggered_at)}</p>
                )}
              </div>
              <Button size="sm" variant="outline" onClick={() => openHistory(alert.id)}>
                See history
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
