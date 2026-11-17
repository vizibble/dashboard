import {
  ClockCounterClockwiseIcon,
  FlaskIcon,
  PauseIcon,
  PencilSimpleIcon,
  PlayIcon,
  TrashIcon,
} from '@phosphor-icons/react';
import { describeAlertCondition } from '@vizibble/shared/alerts';
import { Link, useNavigate } from 'react-router-dom';

import { useAlertDialogs, useAlertQuickActions } from '@/app/pages/alerts/shared/hooks/use-alert-actions';
import { FREQUENCY_LABELS, SEVERITY_LABELS } from '@/app/pages/alerts/shared/lib/labels';
import type { AlertSummary } from '@/app/pages/alerts/shared/types';
import { DataTable, type DataTableColumn } from '@/app/shared/components/data-table';
import { Indicator } from '@/app/shared/components/layout/page-header';
import { RowActions } from '@/app/shared/components/row-actions';
import { formatDate } from '@/app/shared/utils/format-date';
import { pluralise } from '@/app/shared/utils/pluralise';

function StatusCell({ alert }: { alert: AlertSummary }) {
  if (!alert.enabled) {
    return <Indicator tone="gray">Paused</Indicator>;
  }
  if (alert.firing_count > 0) {
    return <Indicator tone="red">{pluralise(alert.firing_count, 'device')} alerting</Indicator>;
  }

  return <Indicator tone="green">All clear</Indicator>;
}

export function AlertsTable({ alerts }: { alerts: AlertSummary[] }) {
  const { can, openDelete, openHistory } = useAlertDialogs();

  const { toggle, test } = useAlertQuickActions();

  const navigate = useNavigate();

  const columns: DataTableColumn<AlertSummary>[] = [
    {
      id: 'name',
      header: 'Alert',
      cell: (alert) => (
        <div className="flex min-w-0 flex-col">
          <Link
            to={`/alerts/${alert.id}`}
            className="text-foreground group-hover:text-primary group-focus-within:text-primary truncate font-medium transition-colors"
          >
            {alert.name}
          </Link>
          <span className="text-muted-foreground truncate text-xs">
            {describeAlertCondition(alert, { label: alert.metric_key, unit: null })}
          </span>
        </div>
      ),
    },
    {
      id: 'severity',
      header: 'Severity',
      className: 'hidden sm:table-cell',
      cell: (alert) => (
        <Indicator tone={alert.severity === 'critical' ? 'red' : 'orange'}>
          {SEVERITY_LABELS[alert.severity]}
        </Indicator>
      ),
    },
    {
      id: 'frequency',
      header: 'Checks',
      className: 'hidden lg:table-cell',
      cell: (alert) => FREQUENCY_LABELS[alert.frequency],
    },
    { id: 'status', header: 'Status', cell: (alert) => <StatusCell alert={alert} /> },
    {
      id: 'last',
      header: 'Last triggered',
      className: 'hidden md:table-cell',
      cell: (alert) =>
        alert.last_triggered_at ? (
          formatDate(alert.last_triggered_at)
        ) : (
          <span className="text-muted-foreground">Never</span>
        ),
    },
    {
      id: 'actions',
      header: <span className="sr-only">Actions</span>,
      className: 'w-14 text-right',
      cell: (alert) => (
        <RowActions
          label={alert.name}
          actions={[
            can.update && {
              label: 'Edit',
              icon: <PencilSimpleIcon />,
              onClick: () => void navigate(`/alerts/${alert.id}`),
            },
            can.update && {
              label: 'Send test to me',
              icon: <FlaskIcon />,
              onClick: () => void test(alert.id),
            },
            { label: 'History', icon: <ClockCounterClockwiseIcon />, onClick: () => openHistory(alert.id) },
            'separator',
            can.update && {
              label: alert.enabled ? 'Pause' : 'Resume',
              icon: alert.enabled ? <PauseIcon /> : <PlayIcon />,
              onClick: () => void toggle(alert.id, !alert.enabled),
            },
            can.delete && {
              label: 'Delete',
              icon: <TrashIcon />,
              destructive: true,
              onClick: () => openDelete(alert.id),
            },
          ]}
        />
      ),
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
