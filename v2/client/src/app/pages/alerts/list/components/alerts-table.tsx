import { Link } from 'react-router-dom';

import { AlertRowActions } from '@/app/pages/alerts/list/components/alert-row-actions';
import { alertCondition, FREQUENCY_LABELS } from '@/app/pages/alerts/shared/lib/labels';
import type { AlertSummary } from '@/app/pages/alerts/shared/types';
import { Indicator } from '@/app/shared/components/layout/page-header';
import { DataTable, type DataTableColumn } from '@/app/shared/components/table/data-table';
import { formatDateTime } from '@/app/shared/utils/time/format-date';

/** Alerts that are quiet or paused. The ones alerting now have their own cards. */
export function AlertsTable({ alerts }: { alerts: AlertSummary[] }) {
  const columns: DataTableColumn<AlertSummary>[] = [
    {
      id: 'name',
      header: 'Alert',
      cell: (alert) => (
        <div className="flex min-w-0 flex-col">
          <Link
            to={`/alerts/${alert.id}`}
            className="text-foreground group-hover:text-primary group-focus-within:text-primary font-medium transition-colors sm:truncate"
          >
            {alert.name}
          </Link>
          <span className="text-muted-foreground text-xs sm:truncate">{alertCondition(alert)}</span>
        </div>
      ),
    },
    {
      id: 'frequency',
      header: 'Checks',
      className: 'hidden lg:table-cell',
      cell: (alert) => FREQUENCY_LABELS[alert.frequency],
    },
    {
      id: 'status',
      className: 'max-sm:whitespace-nowrap',
      header: 'Status',
      cell: (alert) =>
        alert.enabled ? (
          <Indicator tone="green">All clear</Indicator>
        ) : (
          <Indicator tone="gray">Paused</Indicator>
        ),
    },
    {
      id: 'last',
      header: 'Last triggered',
      className: 'hidden md:table-cell',
      cell: (alert) =>
        alert.last_triggered_at ? (
          formatDateTime(alert.last_triggered_at)
        ) : (
          <span className="text-muted-foreground">Never</span>
        ),
    },
    {
      id: 'actions',
      header: <span className="sr-only">Actions</span>,
      className: 'w-14 text-right',
      cell: (alert) => <AlertRowActions alert={alert} />,
    },
  ];

  return (
    <DataTable
      columns={columns}
      rows={alerts}
      getRowId={(alert) => alert.id}
      getRowHref={(alert) => `/alerts/${alert.id}`}
    />
  );
}
