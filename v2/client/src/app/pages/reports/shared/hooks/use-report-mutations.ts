import { useMutation, useQueryClient } from '@tanstack/react-query';

import {
  createReport,
  deleteReport,
  duplicateReport,
  sendReport,
  sendTestReport,
  setReportEnabled,
  updateReport,
} from '@/app/pages/reports/shared/api';
import { reportQueries } from '@/app/pages/reports/shared/queries';
import type { ReportDetail, ReportInput } from '@/app/pages/reports/shared/types';

function useStoreReport(organisationId: string) {
  const queryClient = useQueryClient();

  return async (report: ReportDetail) => {
    queryClient.setQueryData(reportQueries.detail(organisationId, report.id).queryKey, report);
    await queryClient.invalidateQueries({ queryKey: reportQueries.list(organisationId).queryKey });
  };
}

export function useCreateReport(organisationId: string) {
  const store = useStoreReport(organisationId);

  return useMutation({
    mutationFn: (values: ReportInput) => createReport(organisationId, values),
    onSuccess: store,
  });
}

export function useUpdateReport(organisationId: string) {
  const store = useStoreReport(organisationId);

  return useMutation({
    mutationFn: ({ reportId, values }: { reportId: string; values: ReportInput }) =>
      updateReport(organisationId, reportId, values),
    onSuccess: store,
  });
}

export function useSetReportEnabled(organisationId: string) {
  const store = useStoreReport(organisationId);

  return useMutation({
    mutationFn: ({ reportId, enabled }: { reportId: string; enabled: boolean }) =>
      setReportEnabled(organisationId, reportId, enabled),
    onSuccess: store,
  });
}

export function useDuplicateReport(organisationId: string) {
  const store = useStoreReport(organisationId);

  return useMutation({
    mutationFn: (reportId: string) => duplicateReport(organisationId, reportId),
    onSuccess: store,
  });
}

export function useDeleteReport(organisationId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (reportId: string) => deleteReport(organisationId, reportId),
    onSuccess: async (_, reportId) => {
      queryClient.removeQueries({
        queryKey: reportQueries.detail(organisationId, reportId).queryKey,
        exact: true,
      });
      await queryClient.invalidateQueries({ queryKey: reportQueries.list(organisationId).queryKey });
    },
  });
}

function useInvalidateRuns(organisationId: string) {
  const queryClient = useQueryClient();

  return (reportId: string) =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: reportQueries.runs(organisationId, reportId).queryKey }),
      queryClient.invalidateQueries({ queryKey: reportQueries.list(organisationId).queryKey }),
    ]);
}

export function useSendReport(organisationId: string) {
  const invalidate = useInvalidateRuns(organisationId);

  return useMutation({
    mutationFn: (reportId: string) => sendReport(organisationId, reportId),
    onSuccess: (_, reportId) => invalidate(reportId),
  });
}

export function useSendTestReport(organisationId: string) {
  const invalidate = useInvalidateRuns(organisationId);

  return useMutation({
    mutationFn: ({ reportId, email }: { reportId: string; email?: string }) =>
      sendTestReport(organisationId, reportId, email),
    onSuccess: (_, { reportId }) => invalidate(reportId),
  });
}
