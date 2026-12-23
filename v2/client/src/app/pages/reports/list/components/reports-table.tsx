import {
  ClockCounterClockwiseIcon,
  CopyIcon,
  FlaskIcon,
  PaperPlaneTiltIcon,
  PauseIcon,
  PencilSimpleIcon,
  PlayIcon,
  TrashIcon,
} from '@phosphor-icons/react';
import { Link, useNavigate } from 'react-router-dom';

import { useReportDialogs, useReportQuickActions } from '@/app/pages/reports/shared/hooks/use-report-actions';
import { useReportTimezone } from '@/app/pages/reports/shared/hooks/use-report-timezone';
import { describeSchedule, formatInTimezone } from '@/app/pages/reports/shared/lib/labels';
import type { ReportSummary } from '@/app/pages/reports/shared/types';
import { Indicator } from '@/app/shared/components/layout/page-header';
import { DataTable, type DataTableColumn } from '@/app/shared/components/table/data-table';
import { RowActions } from '@/app/shared/components/table/row-actions';
import { Button } from '@/app/shared/components/ui/button';

function RecipientsCell({ report }: { report: ReportSummary }) {
  const [first, ...rest] = report.recipients;

  if (!first) {
    return <span className="text-muted-foreground">None</span>;
  }

  return (
    <span
      className="block max-w-56 truncate"
      title={report.recipients.map((recipient) => recipient.email).join(', ')}
    >
      {first.email}
      {rest.length > 0 && <span className="text-muted-foreground"> +{rest.length}</span>}
    </span>
  );
}

function StatusCell({ report, onSeeWhy }: { report: ReportSummary; onSeeWhy: () => void }) {
  if (!report.enabled) {
    return <Indicator tone="gray">Paused</Indicator>;
  }
  if (report.last_run?.status !== 'failed') {
    return <Indicator tone="green">Active</Indicator>;
  }

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <Indicator tone="red">Failed</Indicator>
      <Button variant="link" size="sm" className="h-auto p-0" onClick={onSeeWhy}>
        See why
      </Button>
    </div>
  );
}

export function ReportsTable({ reports }: { reports: ReportSummary[] }) {
  const timezone = useReportTimezone();

  const { can, openDelete, openSend, openTest, openHistory } = useReportDialogs();

  const { toggle, duplicate } = useReportQuickActions();

  const navigate = useNavigate();

  const columns: DataTableColumn<ReportSummary>[] = [
    {
      id: 'name',
      header: 'Report',
      cell: (report) => (
        <div className="flex min-w-0 flex-col">
          <Link
            to={`/reports/${report.id}`}
            className="text-foreground group-hover:text-primary group-focus-within:text-primary font-medium transition-colors sm:truncate"
          >
            {report.name}
          </Link>
          <span className="text-muted-foreground text-xs sm:truncate lg:hidden">
            {describeSchedule(report)}
          </span>
        </div>
      ),
    },
    {
      id: 'recipients',
      header: 'Recipients',
      className: 'hidden md:table-cell',
      cell: (report) => <RecipientsCell report={report} />,
    },
    {
      id: 'schedule',
      header: 'Schedule',
      className: 'hidden lg:table-cell',
      cell: (report) => describeSchedule(report),
    },
    {
      id: 'next',
      header: 'Next delivery',
      className: 'hidden sm:table-cell',
      cell: (report) =>
        report.next_run_at ? (
          <span className="tabular-nums">{formatInTimezone(report.next_run_at, timezone)}</span>
        ) : (
          <span className="text-muted-foreground">—</span>
        ),
    },
    {
      id: 'status',
      className: 'max-sm:whitespace-nowrap',
      header: 'Status',
      cell: (report) => <StatusCell report={report} onSeeWhy={() => openHistory(report.id)} />,
    },
    {
      id: 'actions',
      header: <span className="sr-only">Actions</span>,
      className: 'w-14 text-right',
      cell: (report) => (
        <RowActions
          label={report.name}
          actions={[
            can.update && {
              label: 'Edit',
              icon: <PencilSimpleIcon />,
              onClick: () => void navigate(`/reports/${report.id}`),
            },
            can.update && {
              label: 'Send now',
              icon: <PaperPlaneTiltIcon />,
              onClick: () => openSend(report.id),
            },
            can.update && { label: 'Send test', icon: <FlaskIcon />, onClick: () => openTest(report.id) },
            {
              label: 'History',
              icon: <ClockCounterClockwiseIcon />,
              onClick: () => openHistory(report.id),
            },
            'separator',
            can.update && {
              label: report.enabled ? 'Pause' : 'Resume',
              icon: report.enabled ? <PauseIcon /> : <PlayIcon />,
              onClick: () => void toggle(report.id, !report.enabled),
            },
            can.create && {
              label: 'Duplicate',
              icon: <CopyIcon />,
              onClick: () => void duplicate(report.id),
            },
            can.delete && {
              label: 'Delete',
              icon: <TrashIcon />,
              destructive: true,
              onClick: () => openDelete(report.id),
            },
          ]}
        />
      ),
    },
  ];

  return (
    <DataTable
      columns={columns}
      rows={reports}
      getRowId={(report) => report.id}
      getRowHref={(report) => `/reports/${report.id}`}
    />
  );
}
