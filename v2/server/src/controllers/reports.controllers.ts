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

import { resolveScope } from '@/lib/analytics/analytics-engine';
import { can } from '@/lib/auth/permissions';
import { ApiError, body, parse, sendData, textParam, uuidParam } from '@/lib/core/http';
import { renderReport } from '@/lib/reports/render-report';
import {
  enqueueReportRun,
  nextRunAt,
  removeReportSchedule,
  syncReportSchedule,
} from '@/lib/reports/report-schedule';
import { currentUserId } from '@/middleware/require-user';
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
import { findCalendarQuery } from '@/models/settings.models';
import { findUserEmailQuery } from '@/models/users.models';

function organisationParam(req: Request) {
  return textParam(req.params.organisationId, 'organisation id');
}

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
    enabled: row.enabled,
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
    emailTitle: row.emailTitle,
    previewText: row.previewText,
    senderName: row.senderName,
    brandColor: row.brandColor,
    footerText: row.footerText,
    blocks: row.blocks,
  };
}

async function sendDetail(res: Response, req: Request, id: string, status = 200) {
  const row = await findReportQuery(id, organisationParam(req));

  if (!row) {
    throw new ApiError(404, 'Report not found');
  }
  const timezone = await organisationTimezone(organisationParam(req));

  return sendData(
    res,
    presentDetail(row, can(req, { report: ['update'] }), timezone),
    status,
    reportDetailSchema,
  );
}

async function reportOrThrow(req: Request) {
  const id = uuidParam(req.params.reportId, 'report id');

  const row = await findReportQuery(id, organisationParam(req));

  if (!row) {
    throw new ApiError(404, 'Report not found');
  }

  return row;
}

/** Every device, location and template a block reads from must belong to the organisation. */
async function assertSourcesInOrganisation(organisationId: string, input: ParsedReportInput) {
  const sources = input.blocks.flatMap((block) => ('sources' in block ? block.sources : []));

  if (sources.length === 0) {
    return;
  }
  const ids = (key: 'device_id' | 'location_id' | 'template_id') => [
    ...new Set(sources.map((source) => source[key]).filter((id): id is string => !!id)),
  ];

  await resolveScope(organisationId, {
    device_ids: ids('device_id'),
    location_ids: ids('location_id'),
    template_ids: ids('template_id'),
    include_child_locations: true,
  });
}

async function syncSchedule(id: string, organisationId: string) {
  const row = await findReportQuery(id, organisationId);

  if (row) {
    await syncReportSchedule(row, await organisationTimezone(organisationId));
  }
}

export async function listReportsController(req: Request, res: Response) {
  const timezone = await organisationTimezone(organisationParam(req));

  const rows = await listReportsQuery(organisationParam(req));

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

  const timezone = await organisationTimezone(organisationParam(req));

  return sendData(
    res,
    presentDetail(row, can(req, { report: ['update'] }), timezone),
    200,
    reportDetailSchema,
  );
}

export async function createReportController(req: Request, res: Response) {
  const organisationId = organisationParam(req);

  const input = parse(saveReportSchema, body(req));

  await assertSourcesInOrganisation(organisationId, input);
  const id = await insertReportQuery(organisationId, currentUserId(req), input);

  await syncSchedule(id, organisationId);

  return sendDetail(res, req, id, 201);
}

export async function updateReportController(req: Request, res: Response) {
  const organisationId = organisationParam(req);

  const current = await reportOrThrow(req);

  const input = parse(saveReportSchema, body(req));

  await assertSourcesInOrganisation(organisationId, input);
  await replaceReportQuery(current.id, organisationId, input);
  await syncSchedule(current.id, organisationId);

  return sendDetail(res, req, current.id);
}

/**
 * Changes a report's schedule, period, wording or blocks while keeping its recipients and
 * branding exactly as saved. Used by AI channels, which may never alter who receives a report.
 */
export async function patchReportController(req: Request, res: Response) {
  const organisationId = organisationParam(req);

  const current = await reportOrThrow(req);

  const changes = parse(reportPatchSchema, body(req));

  const input = parse(saveReportSchema, {
    name: current.name,
    subject: current.subject,
    enabled: current.enabled,
    frequency: current.frequency,
    send_time: current.sendTime,
    weekdays: current.weekdays,
    day_of_month: current.dayOfMonth,
    period: current.period,
    email_title: current.emailTitle,
    preview_text: current.previewText,
    sender_name: current.senderName,
    brand_color: current.brandColor,
    footer_text: current.footerText,
    recipients: current.recipients,
    blocks: current.blocks.map(({ id: _id, ...block }) => block),
    ...changes,
  });

  await assertSourcesInOrganisation(organisationId, input);
  await replaceReportQuery(current.id, organisationId, input);
  await syncSchedule(current.id, organisationId);

  return sendDetail(res, req, current.id);
}

export async function setReportEnabledController(req: Request, res: Response) {
  const organisationId = organisationParam(req);

  const id = uuidParam(req.params.reportId, 'report id');

  const { enabled } = parse(reportEnabledSchema, body(req));

  const row = await setReportEnabledQuery(id, organisationId, enabled);

  if (!row) {
    throw new ApiError(404, 'Report not found');
  }
  await syncSchedule(id, organisationId);

  return sendDetail(res, req, id);
}

/** A paused copy, so duplicating never doubles what recipients receive. */
export async function duplicateReportController(req: Request, res: Response) {
  const organisationId = organisationParam(req);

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
    email_title: source.emailTitle,
    preview_text: source.previewText,
    sender_name: source.senderName,
    brand_color: source.brandColor,
    footer_text: source.footerText,
    recipients: source.recipients,
    blocks: source.blocks.map(({ id: _id, ...block }) => block),
  });

  const id = await insertReportQuery(organisationId, currentUserId(req), input);

  return sendDetail(res, req, id, 201);
}

export async function deleteReportController(req: Request, res: Response) {
  const id = uuidParam(req.params.reportId, 'report id');

  const row = await removeReportQuery(id, organisationParam(req));

  if (!row) {
    throw new ApiError(404, 'Report not found');
  }
  await removeReportSchedule(id);

  return res.status(204).end();
}

/** Sends the report to its recipients now, outside the schedule. */
export async function sendReportController(req: Request, res: Response) {
  const organisationId = organisationParam(req);

  const report = await reportOrThrow(req);

  if (!report.recipients.some((recipient) => recipient.kind === 'to')) {
    throw new ApiError(400, 'Add at least one recipient first');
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
  const organisationId = organisationParam(req);

  const report = await reportOrThrow(req);

  const { email } = parse(testReportSchema, body(req) ?? {});

  const testEmail = email ?? (await findUserEmailQuery(currentUserId(req)));

  if (!testEmail) {
    throw new ApiError(400, 'Enter an email address for the test');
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

  const runs = await listRunsQuery(report.id, organisationParam(req));

  return sendData(res, runs.map(presentRun), 200, reportRunSchema.array());
}

/** Renders an unsaved draft with live data, exactly as the email would look. */
export async function previewReportController(req: Request, res: Response) {
  const organisationId = organisationParam(req);

  const timezone = await organisationTimezone(organisationId);

  const input = parse(reportInputSchema, body(req));

  await assertSourcesInOrganisation(organisationId, input);
  const rendered = await renderReport(
    organisationId,
    {
      id: null,
      name: input.name,
      subject: input.subject,
      emailTitle: input.email_title,
      previewText: input.preview_text,
      period: input.period,
      brandColor: input.brand_color,
      footerText: input.footer_text,
      blocks: input.blocks.map((block, index) => ({ ...block, id: `preview-${index}` })),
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
          enabled: input.enabled,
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
