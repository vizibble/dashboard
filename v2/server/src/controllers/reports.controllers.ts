import {
  reportDetailSchema,
  reportEnabledSchema,
  reportInputSchema,
  reportPatchSchema,
  reportPreviewSchema,
  reportRunSchema,
  reportSummarySchema,
  saveReportSchema,
  testReportSchema,
  type ParsedReportInput,
} from '@vizibble/shared/reports';
import type { Request, Response } from 'express';

import { can } from '@/lib/auth/permissions';
import { ApiError, body, parse, sendData, uuidParam } from '@/lib/core/http';
import { logger } from '@/lib/core/logger';
import { dashboardBlocks } from '@/lib/reports/dashboard-blocks';
import { renderReport } from '@/lib/reports/render-report';
import {
  enqueueReportRun,
  nextRunAt,
  removeReportSchedule,
  syncReportSchedule,
} from '@/lib/reports/report-schedule';
import { currentOrganisationId } from '@/middleware/require-organisation-member';
import { currentUserId } from '@/middleware/require-user';
import { findCalendarQuery, findUserEmailQuery } from '@/models/organisation.models';
import {
  findReportQuery,
  insertReportQuery,
  insertRunQuery,
  listReportsQuery,
  listRunsQuery,
  removeReportQuery,
  replaceReportQuery,
  setReportEnabledQuery,
  type ReportDetailRow,
  type ReportWithSchedule,
  type RunRow,
} from '@/models/reports.models';

/** Reports run on the organisation's own timezone; reports don't store one. */
async function organisationTimezone(organisationId: string) {
  return (await findCalendarQuery(organisationId)).timezone;
}

function presentRun(run: RunRow) {
  return {
    id: run.id,
    trigger: run.trigger,
    status: run.status,
    periodFrom: run.periodFrom,
    periodTo: run.periodTo,
    recipientCount: run.recipientCount,
    error: run.error,
    createdAt: run.createdAt,
    finishedAt: run.finishedAt,
  };
}

function presentSummary(
  row: ReportWithSchedule & { lastRun: RunRow | null },
  canEdit: boolean,
  timezone: string,
) {
  return {
    id: row.id,
    name: row.name,
    subject: row.subject,
    enabled: row.pausedAt === null,
    frequency: row.frequency,
    sendTime: row.sendTime,
    timezone,
    weekdays: row.weekdays,
    dayOfMonth: row.dayOfMonth,
    period: row.period,
    recipients: row.recipients,
    nextRunAt: nextRunAt(row, timezone),
    lastRun: row.lastRun ? presentRun(row.lastRun) : null,
    canEdit,
    updatedAt: row.updatedAt,
  };
}

function presentDetail(row: ReportDetailRow, canEdit: boolean, timezone: string) {
  return {
    ...presentSummary(row, canEdit, timezone),
    dashboardId: row.dashboardId,
    message: row.message,
  };
}

async function sendDetail(res: Response, req: Request, id: string, status = 200) {
  const row = await findReportQuery(id, currentOrganisationId(req));

  if (!row) {
    throw new ApiError(404, 'Report not found.');
  }
  const timezone = await organisationTimezone(currentOrganisationId(req));

  return sendData(
    res,
    presentDetail(row, can(req, { report: ['update'] }), timezone),
    status,
    reportDetailSchema,
  );
}

async function reportOrThrow(req: Request) {
  const id = uuidParam(req.params.reportId, 'report id');

  const row = await findReportQuery(id, currentOrganisationId(req));

  if (!row) {
    throw new ApiError(404, 'Report not found.');
  }

  return row;
}

/** The dashboard must belong to the organisation; rendering checks it. */
function assertDashboard(organisationId: string, input: ParsedReportInput) {
  return dashboardBlocks(organisationId, input.dashboard_id, null);
}

async function syncSchedule(id: string, organisationId: string) {
  const row = await findReportQuery(id, organisationId);

  if (!row) {
    return;
  }
  // The report is already saved: failing here would invite a second, duplicate save. The worker
  // re-syncs all schedules when it starts.
  try {
    await syncReportSchedule(row, await organisationTimezone(organisationId));
  } catch (error) {
    logger.error('Could not schedule report', { reportId: id, error });
  }
}

export async function listReportsController(req: Request, res: Response) {
  const timezone = await organisationTimezone(currentOrganisationId(req));

  const rows = await listReportsQuery(currentOrganisationId(req));

  const canEdit = can(req, { report: ['update'] });

  return sendData(
    res,
    rows.map((row) => presentSummary(row, canEdit, timezone)),
    200,
    reportSummarySchema.array(),
  );
}

export async function getReportController(req: Request, res: Response) {
  const row = await reportOrThrow(req);

  const timezone = await organisationTimezone(currentOrganisationId(req));

  return sendData(
    res,
    presentDetail(row, can(req, { report: ['update'] }), timezone),
    200,
    reportDetailSchema,
  );
}

export async function createReportController(req: Request, res: Response) {
  const organisationId = currentOrganisationId(req);

  const input = parse(saveReportSchema, body(req));

  await assertDashboard(organisationId, input);
  const id = await insertReportQuery(organisationId, currentUserId(req), input);

  await syncSchedule(id, organisationId);

  return sendDetail(res, req, id, 201);
}

export async function updateReportController(req: Request, res: Response) {
  const organisationId = currentOrganisationId(req);

  const current = await reportOrThrow(req);

  const input = parse(saveReportSchema, body(req));

  await assertDashboard(organisationId, input);
  await replaceReportQuery(current.id, organisationId, input);
  await syncSchedule(current.id, organisationId);

  return sendDetail(res, req, current.id);
}

/**
 * Changes a report's schedule, period, wording or dashboard while keeping its recipients
 * exactly as saved. Used by AI channels, which may never alter who receives a report.
 */
export async function patchReportController(req: Request, res: Response) {
  const organisationId = currentOrganisationId(req);

  const current = await reportOrThrow(req);

  const changes = parse(reportPatchSchema, body(req));

  const input = parse(saveReportSchema, {
    name: current.name,
    subject: current.subject,
    enabled: current.pausedAt === null,
    frequency: current.frequency,
    send_time: current.sendTime,
    weekdays: current.weekdays,
    day_of_month: current.dayOfMonth,
    period: current.period,
    dashboard_id: current.dashboardId,
    message: current.message,
    recipients: current.recipients,
    ...changes,
  });

  await assertDashboard(organisationId, input);
  await replaceReportQuery(current.id, organisationId, input);
  await syncSchedule(current.id, organisationId);

  return sendDetail(res, req, current.id);
}

export async function setReportEnabledController(req: Request, res: Response) {
  const organisationId = currentOrganisationId(req);

  const id = uuidParam(req.params.reportId, 'report id');

  const { enabled } = parse(reportEnabledSchema, body(req));

  const row = await setReportEnabledQuery(id, organisationId, enabled);

  if (!row) {
    throw new ApiError(404, 'Report not found.');
  }
  await syncSchedule(id, organisationId);

  return sendDetail(res, req, id);
}

/** A paused copy, so duplicating never doubles what recipients receive. */
export async function duplicateReportController(req: Request, res: Response) {
  const organisationId = currentOrganisationId(req);

  const source = await reportOrThrow(req);

  const input = parse(reportInputSchema, {
    name: `${source.name} (copy)`.slice(0, 160),
    subject: source.subject,
    enabled: false,
    frequency: source.frequency,
    send_time: source.sendTime,
    weekdays: source.weekdays,
    day_of_month: source.dayOfMonth,
    period: source.period,
    dashboard_id: source.dashboardId,
    message: source.message,
    recipients: source.recipients,
  });

  const id = await insertReportQuery(organisationId, currentUserId(req), input);

  return sendDetail(res, req, id, 201);
}

export async function deleteReportController(req: Request, res: Response) {
  const id = uuidParam(req.params.reportId, 'report id');

  const row = await removeReportQuery(id, currentOrganisationId(req));

  if (!row) {
    throw new ApiError(404, 'Report not found.');
  }
  await removeReportSchedule(id);

  return res.status(204).end();
}

/** Sends the report to its recipients now, outside the schedule. */
export async function sendReportController(req: Request, res: Response) {
  const organisationId = currentOrganisationId(req);

  const report = await reportOrThrow(req);

  if (!report.recipients.some((recipient) => recipient.kind === 'to')) {
    throw new ApiError(400, 'Add at least one recipient first.');
  }
  const run = await insertRunQuery({
    organisationId,
    reportId: report.id,
    trigger: 'manual',
    requestedBy: req.userId,
  });

  await enqueueReportRun({ reportId: report.id, organisationId, trigger: 'manual', runId: run.id });

  return sendData(res, presentRun(run), 202, reportRunSchema);
}

/** Sends a copy marked [Test] to one address only: the signed-in user's unless another is given. */
export async function testReportController(req: Request, res: Response) {
  const organisationId = currentOrganisationId(req);

  const report = await reportOrThrow(req);

  const { email } = parse(testReportSchema, body(req) ?? {});

  const testEmail = email ?? (await findUserEmailQuery(currentUserId(req)));

  if (!testEmail) {
    throw new ApiError(400, 'Enter an email address for the test.');
  }
  const run = await insertRunQuery({
    organisationId,
    reportId: report.id,
    trigger: 'test',
    requestedBy: req.userId,
  });

  await enqueueReportRun({ reportId: report.id, organisationId, trigger: 'test', runId: run.id, testEmail });

  return sendData(res, presentRun(run), 202, reportRunSchema);
}

export async function listRunsController(req: Request, res: Response) {
  const report = await reportOrThrow(req);

  const runs = await listRunsQuery(report.id, currentOrganisationId(req));

  return sendData(res, runs.map(presentRun), 200, reportRunSchema.array());
}

/** Renders an unsaved draft with live data, exactly as the email would look. */
export async function previewReportController(req: Request, res: Response) {
  const organisationId = currentOrganisationId(req);

  const timezone = await organisationTimezone(organisationId);

  const input = parse(reportInputSchema, body(req));

  await assertDashboard(organisationId, input);
  const rendered = await renderReport(
    organisationId,
    {
      id: null,
      name: input.name,
      subject: input.subject,
      message: input.message,
      period: input.period,
      dashboardId: input.dashboard_id,
    },
    { preview: true },
  );

  return sendData(
    res,
    {
      subject: rendered.subject,
      html: rendered.html,
      periodLabel: rendered.window.label,
      periodFrom: rendered.window.from,
      periodTo: rendered.window.to,
      nextRunAt: nextRunAt(
        {
          id: '',
          organizationId: organisationId,
          pausedAt: input.enabled ? null : new Date(),
          frequency: input.frequency,
          sendTime: input.send_time,
          weekdays: input.weekdays,
          dayOfMonth: input.day_of_month,
        },
        timezone,
      ),
      warnings: rendered.warnings,
    },
    200,
    reportPreviewSchema,
  );
}
