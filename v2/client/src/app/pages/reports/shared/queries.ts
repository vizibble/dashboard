import { queryOptions } from '@tanstack/react-query';

import { getDashboards } from '@/app/pages/dashboards/shared/api';
import { getReport, getReportRuns, getReports, previewReport } from '@/app/pages/reports/shared/api';
import type { ReportInput } from '@/app/pages/reports/shared/types';

/** Query definitions for reports. Keys: ['reports', organisationId, scope, ...params]. */
export const reportQueries = {
  all: (organisationId: string) => ['reports', organisationId] as const,
  list: (organisationId: string) =>
    queryOptions({
      queryKey: [...reportQueries.all(organisationId), 'list'] as const,
      queryFn: ({ signal }) => getReports(organisationId, signal),
    }),
  detail: (organisationId: string, reportId: string) =>
    queryOptions({
      queryKey: [...reportQueries.all(organisationId), 'detail', reportId] as const,
      queryFn: ({ signal }) => getReport(organisationId, reportId, signal),
    }),
  runs: (organisationId: string, reportId: string) =>
    queryOptions({
      queryKey: [...reportQueries.all(organisationId), 'runs', reportId] as const,
      queryFn: ({ signal }) => getReportRuns(organisationId, reportId, signal),
    }),
  /** Every dashboard the user can see, to pick the one a report emails. */
  dashboards: (organisationId: string) =>
    queryOptions({
      queryKey: [...reportQueries.all(organisationId), 'dashboards'] as const,
      queryFn: ({ signal }) => getDashboards(organisationId, {}, signal),
    }),
  /** Renders live data, so an unchanged draft reuses its result for a minute. */
  preview: (organisationId: string, values: ReportInput) =>
    queryOptions({
      queryKey: [...reportQueries.all(organisationId), 'preview', values] as const,
      queryFn: ({ signal }) => previewReport(organisationId, values, signal),
      staleTime: 60_000,
      retry: false,
    }),
};
