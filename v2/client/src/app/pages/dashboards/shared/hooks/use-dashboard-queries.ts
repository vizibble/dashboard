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

/** Options for data that stays on screen while it refreshes, polling every `pollSeconds` (0 = off). */
function livePolling(pollSeconds: number) {
  return {
    placeholderData: keepPreviousData,
    refetchInterval: pollSeconds > 0 ? pollSeconds * 1000 : (false as const),
    refetchIntervalInBackground: false,
  };
}

/** Dashboards saved for one organisation, location or device. */
export function useFetchDashboards(organisationId: string, target: DashboardTarget) {
  return useQuery(dashboardQueries.list(organisationId, target));
}

/** One dashboard with its widgets. */
export function useFetchDashboard(organisationId: string, dashboardId: string | undefined) {
  const options = dashboardQueries.detail(organisationId, dashboardId ?? '');

  return useQuery({
    ...options,
    queryFn: dashboardId ? options.queryFn : skipToken,
  });
}

/** Every widget's data in one request. Identical queries are de-duplicated by the server. */
export function useDashboardData(organisationId: string, queries: AnalyticsQuery[], pollSeconds: number) {
  const options = analyticsQueries.data(organisationId, queries);

  return useQuery({
    ...options,
    queryFn: queries.length > 0 ? options.queryFn : skipToken,
    ...livePolling(pollSeconds),
  });
}

/** Parameters available on the devices in a scope. */
export function useDiscoverMetrics(organisationId: string, scope: AnalyticsQuery['scope'], enabled = true) {
  const options = analyticsQueries.metrics(organisationId, scope);

  return useQuery({
    ...options,
    queryFn: enabled ? options.queryFn : skipToken,
  });
}

/** The dashboard's share link, or null when it has none. Editors only. */
export function useFetchShareLink(organisationId: string, dashboardId: string) {
  return useQuery(dashboardQueries.shareLink(organisationId, dashboardId));
}

/** A dashboard opened through a share link (no sign-in). */
export function useFetchPublicDashboard(token: string) {
  return useQuery(publicDashboardQueries.detail(token));
}

/** Every widget's data for a shared dashboard; the server builds the queries from the saved widgets. */
export function usePublicDashboardData(
  token: string,
  period: PublicDashboardQuery | null,
  pollSeconds: number,
) {
  const options = publicDashboardQueries.data(token, period ?? { time_range: '24h' });

  return useQuery({
    ...options,
    queryFn: period ? options.queryFn : skipToken,
    ...livePolling(pollSeconds),
  });
}
