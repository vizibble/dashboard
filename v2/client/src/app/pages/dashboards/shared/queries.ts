import { queryOptions } from '@tanstack/react-query';

import {
  discoverMetrics,
  getDashboard,
  getDashboards,
  getPublicDashboard,
  getShareLink,
  queryPublicDashboard,
  runAnalytics,
} from '@/app/pages/dashboards/shared/api';
import { targetIds } from '@/app/pages/dashboards/shared/lib/dashboard-target';
import type {
  AnalyticsQuery,
  DashboardTarget,
  PublicDashboardQuery,
} from '@/app/pages/dashboards/shared/types';

/** Query definitions for dashboards. Keys: ['dashboards', organisationId, scope, ...params]. */
export const dashboardQueries = {
  all: (organisationId: string) => ['dashboards', organisationId] as const,
  lists: (organisationId: string) => [...dashboardQueries.all(organisationId), 'list'] as const,
  list: (organisationId: string, target: DashboardTarget) =>
    queryOptions({
      queryKey: [...dashboardQueries.lists(organisationId), target] as const,
      queryFn: ({ signal }) =>
        getDashboards(organisationId, { scope: target.scope, ...targetIds(target) }, signal),
    }),
  detail: (organisationId: string, dashboardId: string) =>
    queryOptions({
      queryKey: [...dashboardQueries.all(organisationId), 'detail', dashboardId] as const,
      queryFn: ({ signal }) => getDashboard(organisationId, dashboardId, signal),
    }),
  shareLink: (organisationId: string, dashboardId: string) =>
    queryOptions({
      queryKey: [...dashboardQueries.all(organisationId), 'share-link', dashboardId] as const,
      queryFn: ({ signal }) => getShareLink(organisationId, dashboardId, signal),
    }),
};

/** Query definitions for a dashboard opened through a share link. Keys: ['public-dashboard', token, ...]. */
export const publicDashboardQueries = {
  all: (token: string) => ['public-dashboard', token] as const,
  detail: (token: string) =>
    queryOptions({
      queryKey: [...publicDashboardQueries.all(token), 'detail'] as const,
      queryFn: ({ signal }) => getPublicDashboard(token, signal),
      retry: false,
    }),
  data: (token: string, period: PublicDashboardQuery) =>
    queryOptions({
      queryKey: [...publicDashboardQueries.all(token), 'data', period] as const,
      queryFn: ({ signal }) => queryPublicDashboard(token, period, signal),
    }),
};

/** Query definitions for analytics. Keys: ['analytics', organisationId, scope, ...params]. */
export const analyticsQueries = {
  all: (organisationId: string) => ['analytics', organisationId] as const,
  dataKey: (organisationId: string) => [...analyticsQueries.all(organisationId), 'data'] as const,
  data: (organisationId: string, queries: AnalyticsQuery[]) =>
    queryOptions({
      queryKey: [...analyticsQueries.dataKey(organisationId), queries] as const,
      queryFn: ({ signal }) => runAnalytics(organisationId, queries, signal),
    }),
  metrics: (organisationId: string, scope: AnalyticsQuery['scope']) =>
    queryOptions({
      queryKey: [...analyticsQueries.all(organisationId), 'metrics', scope] as const,
      queryFn: ({ signal }) => discoverMetrics(organisationId, scope, signal),
      staleTime: 60_000,
    }),
};
