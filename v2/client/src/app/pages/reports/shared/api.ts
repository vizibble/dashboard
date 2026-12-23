import {
  reportDetailSchema,
  reportPreviewSchema,
  reportRunSchema,
  reportSummarySchema,
} from '@vizibble/shared/reports';
import { buildPath, routes } from '@vizibble/shared/routes';

import type { ReportInput } from '@/app/pages/reports/shared/types';
import { api } from '@/app/shared/utils/api/api-request';

export function getReports(organisationId: string, signal?: AbortSignal) {
  return api.get(buildPath(routes.reports.collection, { organisationId }), reportSummarySchema.array(), {
    signal,
  });
}

export function getReport(organisationId: string, reportId: string, signal?: AbortSignal) {
  return api.get(buildPath(routes.reports.item, { organisationId, reportId }), reportDetailSchema, {
    signal,
  });
}

export function getReportRuns(organisationId: string, reportId: string, signal?: AbortSignal) {
  return api.get(buildPath(routes.reports.runs, { organisationId, reportId }), reportRunSchema.array(), {
    signal,
  });
}

export function previewReport(organisationId: string, values: ReportInput, signal?: AbortSignal) {
  return api.post(buildPath(routes.reports.preview, { organisationId }), values, reportPreviewSchema, {
    signal,
  });
}

export function createReport(organisationId: string, values: ReportInput) {
  return api.post(buildPath(routes.reports.collection, { organisationId }), values, reportDetailSchema);
}

export function updateReport(organisationId: string, reportId: string, values: ReportInput) {
  return api.put(buildPath(routes.reports.item, { organisationId, reportId }), values, reportDetailSchema);
}

export function setReportEnabled(organisationId: string, reportId: string, enabled: boolean) {
  return api.put(
    buildPath(routes.reports.enabled, { organisationId, reportId }),
    { enabled },
    reportDetailSchema,
  );
}

export function duplicateReport(organisationId: string, reportId: string) {
  return api.post(
    buildPath(routes.reports.duplicate, { organisationId, reportId }),
    undefined,
    reportDetailSchema,
  );
}

export function deleteReport(organisationId: string, reportId: string) {
  return api.delete(buildPath(routes.reports.item, { organisationId, reportId }));
}

export function sendReport(organisationId: string, reportId: string) {
  return api.post(buildPath(routes.reports.send, { organisationId, reportId }), undefined, reportRunSchema);
}

export function sendTestReport(organisationId: string, reportId: string, email?: string) {
  return api.post(
    buildPath(routes.reports.test, { organisationId, reportId }),
    email ? { email } : {},
    reportRunSchema,
  );
}
