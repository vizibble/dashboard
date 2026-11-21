import { keepPreviousData, skipToken, useQuery } from '@tanstack/react-query';

import {
  analyticsQueries,
  dashboardQueries,
  publicDashboardQueries,
} from '@/app/pages/dashboards/shared/queries';
import type {
  AnalyticsQuery,
  DashboardTarget,
  PublicDashboardQuery,
} from '@/app/pages/dashboards/shared/types';

/** Polling interval in ms, or false when refresh is off. */
function refetchEvery(pollSeconds: number) {
  if (pollSeconds > 0) {
    return pollSeconds * 1000;
  }

  return false as const;
}

/** Dashboards saved for one organisation, location or device. */
export function useFetchDashboards(organisationId: string, target: DashboardTarget) {
  const query = useQuery(dashboardQueries.list(organisationId, target));

  return query;
}

/** One dashboard with its widgets. */
export function useFetchDashboard(organisationId: string, dashboardId: string | undefined) {
  const options = dashboardQueries.detail(organisationId, dashboardId ?? '');

  const query = useQuery({
    ...options,
    queryFn: dashboardId ? options.queryFn : skipToken,
  });

  return query;
}

/** Every widget's data in one request. Identical queries are de-duplicated by the server. */
export function useDashboardData(organisationId: string, queries: AnalyticsQuery[], pollSeconds: number) {
  const options = analyticsQueries.data(organisationId, queries);

  const query = useQuery({
    ...options,
    queryFn: queries.length > 0 ? options.queryFn : skipToken,
    placeholderData: keepPreviousData,
    refetchInterval: refetchEvery(pollSeconds),
    refetchIntervalInBackground: false,
  });

  return query;
}

/** Parameters available on the devices in a scope. */
export function useDiscoverMetrics(organisationId: string, scope: AnalyticsQuery['scope'], enabled = true) {
  const options = analyticsQueries.metrics(organisationId, scope);

  const query = useQuery({
    ...options,
    queryFn: enabled ? options.queryFn : skipToken,
  });

  return query;
}

/** The dashboard's share link, or null when it has none. Editors only. */
export function useFetchShareLink(organisationId: string, dashboardId: string) {
  const query = useQuery(dashboardQueries.shareLink(organisationId, dashboardId));

  return query;
}

/** A dashboard opened through a share link (no sign-in). */
export function useFetchPublicDashboard(token: string) {
  const query = useQuery(publicDashboardQueries.detail(token));

  return query;
}

/** Every widget's data for a shared dashboard; the server builds the queries from the saved widgets. */
export function usePublicDashboardData(
  token: string,
  period: PublicDashboardQuery | null,
  pollSeconds: number,
) {
  const options = publicDashboardQueries.data(token, period ?? { time_range: '24h' });

  const query = useQuery({
    ...options,
    queryFn: period ? options.queryFn : skipToken,
    placeholderData: keepPreviousData,
    refetchInterval: refetchEvery(pollSeconds),
    refetchIntervalInBackground: false,
  });

  return query;
}
