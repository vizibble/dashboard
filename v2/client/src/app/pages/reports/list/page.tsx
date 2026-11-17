import { EnvelopeSimpleIcon, PlusIcon } from '@phosphor-icons/react';
import { useCallback } from 'react';
import { Link } from 'react-router-dom';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { ReportsTable } from '@/app/pages/reports/list/components/reports-table';
import { ReportDialogs } from '@/app/pages/reports/shared/components/report-dialogs';
import { useReportPermissions } from '@/app/pages/reports/shared/hooks/use-report-actions';
import { useFetchReports } from '@/app/pages/reports/shared/hooks/use-report-queries';
import type { ReportSummary } from '@/app/pages/reports/shared/types';
import { ListMessage, ListNoMatch, ListView } from '@/app/shared/components/layout/list-view';
import { PageContainer } from '@/app/shared/components/layout/page-container';
import { PageHeader } from '@/app/shared/components/layout/page-header';
import { EmptyState } from '@/app/shared/components/states/empty-state';
import { ErrorState } from '@/app/shared/components/states/error-state';
import { TableSkeleton } from '@/app/shared/components/states/table-skeleton';
import { Button } from '@/app/shared/components/ui/button';
import { useTextFilter } from '@/app/shared/hooks/use-text-filter';

const SKELETON_COLUMNS = [
  { id: 'name', header: 'Report', skeletonClassName: 'w-40' },
  { id: 'recipients', header: 'Recipients', skeletonClassName: 'w-32' },
  { id: 'schedule', header: 'Schedule', skeletonClassName: 'w-36' },
  { id: 'next', header: 'Next delivery', skeletonClassName: 'w-28' },
  { id: 'status', header: 'Status', skeletonClassName: 'w-16' },
];

function NewReportButton({ size }: { size?: 'sm' }) {
  return (
    <Button size={size} asChild>
      <Link to="/reports/new">
        <PlusIcon /> New report
      </Link>
    </Button>
  );
}

export function ReportsListPage() {
  const { organisation } = useOrganisationContext();

  const can = useReportPermissions();

  const { data: reports = [], isLoading, isFetching, isError, refetch } = useFetchReports(organisation.id);

  const getSearchText = useCallback(
    (report: ReportSummary) => [
      report.name,
      report.subject,
      ...report.recipients.map((recipient) => recipient.email),
    ],
    [],
  );

  const {
    query: search,
    setQuery: setSearch,
    filtered: visibleReports,
  } = useTextFilter(reports, getSearchText);

  const content = getContent();

  function getContent() {
    if (isLoading) {
      return <TableSkeleton columns={SKELETON_COLUMNS} rowCount={4} />;
    }

    if (isError) {
      return (
        <ListMessage>
          <ErrorState
            title="Could not load reports"
            message="We couldn't retrieve your reports. Please check your connection and try again."
            onRetry={() => void refetch()}
            isRetrying={isFetching}
          />
        </ListMessage>
      );
    }

    if (reports.length === 0) {
      return (
        <ListMessage>
          <EmptyState
            icon={EnvelopeSimpleIcon}
            title="No reports yet"
            description="Email key numbers, charts and device status to your team every day, week or month."
            action={can.create ? <NewReportButton /> : undefined}
          />
        </ListMessage>
      );
    }

    if (visibleReports.length === 0) {
      return <ListNoMatch query={search} onClear={() => setSearch('')} />;
    }

    return <ReportsTable reports={visibleReports} />;
  }

  return (
    <PageContainer>
      <PageHeader
        title="Reports"
        description="Scheduled emails with your key numbers."
        actions={can.create && <NewReportButton size="sm" />}
      />
      <ListView
        search={{ value: search, onChange: setSearch, placeholder: 'Search reports or recipients…' }}
        count={{ shown: visibleReports.length, total: reports.length }}
        isRefetching={!isLoading && isFetching}
      >
        {content}
      </ListView>
      <ReportDialogs reports={reports} />
    </PageContainer>
  );
}
