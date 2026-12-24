import { useMemo, useState } from 'react';

import {
  useFetchPublicDashboard,
  usePublicDashboardData,
} from '@/app/pages/dashboards/shared/hooks/use-dashboard-queries';
import { FALLBACK_POLL_SECONDS, isLiveRange } from '@/app/pages/dashboards/shared/lib/dashboard-filters';
import type { DashboardDetail, PublicDashboardQuery, TimeRange } from '@/app/pages/dashboards/shared/types';

/** The period to show: the viewer's choice, else the dashboard's saved range (custom ranges included). */
function periodFor(dashboard: DashboardDetail, chosen: TimeRange | null): PublicDashboardQuery {
  const timeRange = chosen ?? dashboard.time_range;

  if (timeRange !== 'custom') {
    return { time_range: timeRange };
  }

  return {
    time_range: 'custom',
    time_from: dashboard.time_from?.toISOString() ?? null,
    time_to: dashboard.time_to?.toISOString() ?? null,
  };
}

/** A dashboard opened through a share link: its widgets, their data, and the viewer's period. */
export function usePublicDashboard(token: string) {
  const { data: dashboard, isPending, isError } = useFetchPublicDashboard(token);

  const [timeRange, setTimeRange] = useState<TimeRange | null>(null);

  const period = useMemo(() => (dashboard ? periodFor(dashboard, timeRange) : null), [dashboard, timeRange]);

  // Share links have no live connection; live ranges poll instead.
  const pollSeconds = period && isLiveRange(period.time_range) ? FALLBACK_POLL_SECONDS : 0;

  const { data, isFetching, isError: isDataError } = usePublicDashboardData(token, period, pollSeconds);

  const resultById = useMemo(
    () => new Map((data?.results ?? []).map((result) => [result.id, result])),
    [data],
  );

  return {
    dashboard,
    isPending,
    isError,
    timeRange: period?.time_range ?? null,
    setTimeRange,
    resultById,
    isFetching,
    isDataError,
  };
}
