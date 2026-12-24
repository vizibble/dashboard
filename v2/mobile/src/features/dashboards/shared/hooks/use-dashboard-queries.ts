import { skipToken, useQuery } from '@tanstack/react-query';

import { fetchDashboard, fetchDashboards } from '../api';

export function useDashboards(organisationId: string | undefined) {
  return useQuery({
    queryKey: ['dashboards', organisationId],
    queryFn: organisationId ? ({ signal }) => fetchDashboards(organisationId, signal) : skipToken,
  });
}

export function useDashboard(organisationId: string | undefined, dashboardId: string | undefined) {
  return useQuery({
    queryKey: ['dashboard', organisationId, dashboardId],
    queryFn:
      organisationId && dashboardId
        ? ({ signal }) => fetchDashboard(organisationId, dashboardId, signal)
        : skipToken,
  });
}
