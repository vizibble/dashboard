import { timeRanges } from '@vizibble/shared/dashboards';
import { useParams } from 'react-router-dom';

import { PublicWidgetGrid } from '@/app/pages/dashboards/public/components/public-widget-grid';
import { DashboardSkeleton } from '@/app/pages/dashboards/shared/components/workspace/dashboard-states';
import { usePublicDashboard } from '@/app/pages/dashboards/shared/hooks/use-public-dashboard';
import { availableTimeRanges } from '@/app/pages/dashboards/shared/lib/dashboard-filters';
import type { TimeRange } from '@/app/pages/dashboards/shared/types';
import { PageContainer } from '@/app/shared/components/layout/page-container';
import { EmptyState } from '@/app/shared/components/states/empty-state';
import { ErrorPanel } from '@/app/shared/components/states/error-panel';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/app/shared/components/ui/select';
import { isOneOf } from '@/app/shared/utils/is-one-of';
import { TIME_RANGE_LABELS } from '@/app/shared/utils/time/time-ranges';

function rangeOptions(savedRange: TimeRange): TimeRange[] {
  return availableTimeRanges(false, savedRange).filter(
    (range) => range !== 'custom' || savedRange === 'custom',
  );
}

export function SharedDashboardPage() {
  const { token = '' } = useParams();

  return (
    <main className="bg-app min-h-svh py-8 sm:py-10">
      <PageContainer size="full">
        <PublicDashboardContent token={token} />
      </PageContainer>
    </main>
  );
}

function PublicDashboardContent({ token }: { token: string }) {
  const { dashboard, isPending, isError, timeRange, setTimeRange, resultById, isFetching, isDataError } =
    usePublicDashboard(token);

  if (isPending) {
    return <DashboardSkeleton />;
  }

  if (isError || !dashboard) {
    return (
      <ErrorPanel
        title="Dashboard unavailable"
        message="This sharing link may have expired or been turned off. Ask the person who shared it for a new link."
      />
    );
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-5 border-b pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0 space-y-2">
          <div className="flex items-center gap-2">
            <span className="bg-muted text-muted-foreground inline-flex items-center rounded-md px-2 py-1 text-xs font-medium">
              Shared dashboard
            </span>
          </div>

          <h1 className="truncate text-2xl font-semibold tracking-tight sm:text-3xl">{dashboard.name}</h1>

          {dashboard.description ? (
            <p className="text-muted-foreground max-w-2xl text-sm leading-relaxed">{dashboard.description}</p>
          ) : null}
        </div>

        <div className="flex shrink-0 flex-col gap-1.5">
          <span className="text-muted-foreground text-xs font-medium">Time period</span>
          <Select
            value={timeRange ?? dashboard.time_range}
            onValueChange={(value) => isOneOf(timeRanges, value) && setTimeRange(value)}
          >
            <SelectTrigger size="sm" className="w-40 max-sm:w-full" aria-label="Select time period">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {rangeOptions(dashboard.time_range).map((range) => (
                <SelectItem key={range} value={range}>
                  {range === 'custom' ? 'Custom range' : TIME_RANGE_LABELS[range]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </header>

      {dashboard.widgets.length === 0 ? (
        <div className="surface">
          <EmptyState title="Nothing to show yet" description="No widgets have been added yet." />
        </div>
      ) : (
        <PublicWidgetGrid
          widgets={dashboard.widgets}
          resultById={resultById}
          isLoading={isFetching}
          isError={isDataError}
        />
      )}
    </div>
  );
}
