import { PlusIcon } from '@phosphor-icons/react';
import { useCallback } from 'react';
import { Link } from 'react-router-dom';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { AlertingNow } from '@/app/pages/alerts/list/components/alerting-now';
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

  const isAlerting = (alert: AlertSummary) => alert.enabled && alert.firing_count > 0;

  const alerting = visibleAlerts.filter(isAlerting);

  const others = visibleAlerts.filter((alert) => !isAlerting(alert));

  const otherTotal = alerts.filter((alert) => !isAlerting(alert)).length;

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
            message="Couldn't load your alerts. Check your connection and try again."
            onRetry={() => void refetch()}
            isRetrying={isFetching}
          />
        </ListMessage>
      );
    }

    if (alerts.length === 0) {
      return (
        <ListMessage>
          <EmptyState title="No alerts yet" action={can.create ? <NewAlertButton /> : undefined} />
        </ListMessage>
      );
    }

    if (visibleAlerts.length === 0) {
      return <ListNoMatch query={search} onClear={() => setSearch('')} />;
    }

    if (others.length === 0) {
      return (
        <ListMessage>
          <p className="text-muted-foreground text-sm">No other alerts{search && ' match'}.</p>
        </ListMessage>
      );
    }

    return <AlertsTable alerts={others} />;
  }

  return (
    <PageContainer>
      <PageHeader title="Alerts" actions={can.create && <NewAlertButton size="sm" />} />
      {alerting.length > 0 && <AlertingNow alerts={alerting} />}
      <ListView
        search={{ value: search, onChange: setSearch, placeholder: 'Search alerts…' }}
        count={{ shown: others.length, total: otherTotal }}
        isRefetching={!isLoading && isFetching}
      >
        {content}
      </ListView>
      <AlertDialogs alerts={alerts} />
    </PageContainer>
  );
}
