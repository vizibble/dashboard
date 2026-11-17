import { BellIcon, PlusIcon } from '@phosphor-icons/react';
import { useCallback } from 'react';
import { Link } from 'react-router-dom';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { AlertsTable } from '@/app/pages/alerts/list/components/alerts-table';
import { AlertDialogs } from '@/app/pages/alerts/shared/components/alert-dialogs';
import { useAlertPermissions } from '@/app/pages/alerts/shared/hooks/use-alert-actions';
import { useFetchAlerts } from '@/app/pages/alerts/shared/hooks/use-alert-queries';
import type { AlertSummary } from '@/app/pages/alerts/shared/types';
import { ListMessage, ListNoMatch, ListView } from '@/app/shared/components/layout/list-view';
import { PageContainer } from '@/app/shared/components/layout/page-container';
import { PageHeader } from '@/app/shared/components/layout/page-header';
import { EmptyState } from '@/app/shared/components/states/empty-state';
import { ErrorState } from '@/app/shared/components/states/error-state';
import { TableSkeleton } from '@/app/shared/components/states/table-skeleton';
import { Button } from '@/app/shared/components/ui/button';
import { useTextFilter } from '@/app/shared/hooks/use-text-filter';

const SKELETON_COLUMNS = [
  { id: 'name', header: 'Alert', skeletonClassName: 'w-40' },
  { id: 'severity', header: 'Severity', skeletonClassName: 'w-16' },
  { id: 'frequency', header: 'Checks', skeletonClassName: 'w-28' },
  { id: 'status', header: 'Status', skeletonClassName: 'w-20' },
  { id: 'last', header: 'Last triggered', skeletonClassName: 'w-24' },
];

function NewAlertButton({ size }: { size?: 'sm' }) {
  return (
    <Button size={size} asChild>
      <Link to="/alerts/new">
        <PlusIcon /> New alert
      </Link>
    </Button>
  );
}

export function AlertsListPage() {
  const { organisation } = useOrganisationContext();

  const can = useAlertPermissions();

  const { data: alerts = [], isLoading, isFetching, isError, refetch } = useFetchAlerts(organisation.id);

  const getSearchText = useCallback((alert: AlertSummary) => [alert.name, alert.metric_key], []);

  const {
    query: search,
    setQuery: setSearch,
    filtered: visibleAlerts,
  } = useTextFilter(alerts, getSearchText);

  const content = getContent();

  function getContent() {
    if (isLoading) {
      return <TableSkeleton columns={SKELETON_COLUMNS} rowCount={4} />;
    }

    if (isError) {
      return (
        <ListMessage>
          <ErrorState
            title="Could not load alerts"
            message="We couldn't retrieve your alerts. Please check your connection and try again."
            onRetry={() => void refetch()}
            isRetrying={isFetching}
          />
        </ListMessage>
      );
    }

    if (alerts.length === 0) {
      return (
        <ListMessage>
          <EmptyState
            icon={BellIcon}
            title="No alerts yet"
            description="Get an email when a reading crosses a limit, as it happens or every hour, day or week."
            action={can.create ? <NewAlertButton /> : undefined}
          />
        </ListMessage>
      );
    }

    if (visibleAlerts.length === 0) {
      return <ListNoMatch query={search} onClear={() => setSearch('')} />;
    }

    return <AlertsTable alerts={visibleAlerts} />;
  }

  return (
    <PageContainer>
      <PageHeader
        title="Alerts"
        description="Emails that tell your team when a reading crosses a limit."
        actions={can.create && <NewAlertButton size="sm" />}
      />
      <ListView
        search={{ value: search, onChange: setSearch, placeholder: 'Search alerts…' }}
        count={{ shown: visibleAlerts.length, total: alerts.length }}
        isRefetching={!isLoading && isFetching}
      >
        {content}
      </ListView>
      <AlertDialogs alerts={alerts} />
    </PageContainer>
  );
}
