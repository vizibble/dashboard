import { keepPreviousData, skipToken, useQuery } from '@tanstack/react-query';

import { isRunActive } from '@/app/pages/reports/shared/lib/labels';
import { reportQueries } from '@/app/pages/reports/shared/queries';
import type { ReportInput } from '@/app/pages/reports/shared/types';

/** Polls while a send is in flight, so its status moves on without a refresh. */
export function useFetchReports(organisationId: string) {
  return useQuery({
    ...reportQueries.list(organisationId),
    refetchInterval: (query) =>
      query.state.data?.some((report) => report.last_run && isRunActive(report.last_run)) ? 4_000 : false,
  });
}

export function useFetchReport(organisationId: string, reportId: string | undefined) {
  const options = reportQueries.detail(organisationId, reportId ?? '');

  return useQuery({ ...options, queryFn: reportId ? options.queryFn : skipToken });
}

export function useFetchReportRuns(organisationId: string, reportId: string | undefined) {
  const options = reportQueries.runs(organisationId, reportId ?? '');

  return useQuery({
    ...options,
    queryFn: reportId ? options.queryFn : skipToken,
    refetchInterval: (query) => (query.state.data?.some(isRunActive) ? 3_000 : false),
  });
}

export function useReportDashboards(organisationId: string) {
  return useQuery(reportQueries.dashboards(organisationId));
}

/** Keeps the last rendered email on screen while the next draft renders. */
export function useReportPreview(organisationId: string, values: ReportInput) {
  const options = reportQueries.preview(organisationId, values);

  return useQuery({
    ...options,
    queryFn: values.dashboard_id ? options.queryFn : skipToken,
    placeholderData: keepPreviousData,
  });
}
