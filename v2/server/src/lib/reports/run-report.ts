import type { ReportPeriod } from '@vizibble/shared/reports';
import type { Job } from 'bullmq';

import { logger } from '@/lib/core/logger';
import { sendComposedMessage, type EmailJob, type ReportRunJob } from '@/lib/email/email';
import { renderReport } from '@/lib/reports/render-report';
import { reconcileReportSchedules, removeReportSchedule } from '@/lib/reports/report-schedule';
import { findCalendarQuery } from '@/models/organisation.models';
import {
  findOrCreateJobRunQuery,
  findReportQuery,
  findRunQuery,
  listEnabledReportsQuery,
  updateRunQuery,
  type ReportDetailRow,
} from '@/models/reports.models';

function recipientsFor(report: ReportDetailRow, job: ReportRunJob) {
  if (job.trigger === 'test') {
    return { to: job.testEmail ? [job.testEmail] : [], cc: [], bcc: [] };
  }
  const of = (kind: 'to' | 'cc' | 'bcc') =>
    report.recipients.filter((recipient) => recipient.kind === kind).map((recipient) => recipient.email);

  return { to: of('to'), cc: of('cc'), bcc: of('bcc') };
}

/** Manual and test runs exist before the job; a scheduled tick creates its run once per job. */
function runFor(job: Job<EmailJob>, data: ReportRunJob) {
  if (data.runId) {
    return findRunQuery(data.runId);
  }

  return findOrCreateJobRunQuery({
    organisationId: data.organisationId,
    reportId: data.reportId,
    jobId: job.id ?? crypto.randomUUID(),
  });
}

/** Renders the report with fresh data and sends it. Throwing lets BullMQ retry the run. */
export async function runReport(job: Job<EmailJob>, data: ReportRunJob) {
  const report = await findReportQuery(data.reportId, data.organisationId);

  if (!report) {
    // Deleted after the tick was queued.
    await removeReportSchedule(data.reportId);

    return;
  }

  const run = await runFor(job, data);

  // A redelivered job must not email the same report again.
  if (!run || ['sent', 'failed', 'skipped'].includes(run.status)) {
    return;
  }
  if (run.status === 'sending') {
    await updateRunQuery(run.id, {
      status: 'failed',
      error: 'This may already have been sent. Check before sending again.',
      finishedAt: new Date(),
    });

    return;
  }

  if (data.trigger === 'scheduled' && report.pausedAt) {
    await updateRunQuery(run.id, {
      status: 'skipped',
      error: 'The report is paused',
      finishedAt: new Date(),
    });

    return;
  }

  const recipients = recipientsFor(report, data);

  if (recipients.to.length === 0) {
    await updateRunQuery(run.id, {
      status: 'failed',
      error: 'The report has no recipients',
      finishedAt: new Date(),
    });

    return;
  }

  await updateRunQuery(run.id, { status: 'rendering', error: null });
  const rendered = await renderReport(data.organisationId, {
    id: report.id,
    name: report.name,
    subject: data.trigger === 'test' ? `[Test] ${report.subject}` : report.subject,
    message: report.message,
    period: report.period as ReportPeriod,
    dashboardId: report.dashboardId,
  });

  await updateRunQuery(run.id, {
    status: 'sending',
    periodFrom: rendered.window.from,
    periodTo: rendered.window.to,
    recipientCount: recipients.to.length + recipients.cc.length + recipients.bcc.length,
  });
  try {
    await sendComposedMessage({
      senderName: null,
      ...recipients,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
      manageUrl: rendered.manageUrl,
      attachments: rendered.attachments,
    });
  } catch (error) {
    // Not sent, so the retry may send it: only a run left at "sending" is in doubt.
    await updateRunQuery(run.id, { status: 'rendering' });
    throw error;
  }
  await updateRunQuery(run.id, { status: 'sent', finishedAt: new Date() });
}

/** Called when a run has used its last attempt. */
export async function failReportRun(job: Job<EmailJob>, data: ReportRunJob, error: Error) {
  const run = await runFor(job, data);

  if (run) {
    await updateRunQuery(run.id, { status: 'failed', error: error.message, finishedAt: new Date() });
  }
}

export async function syncReportSchedules() {
  const reports = await listEnabledReportsQuery();

  const timezones = new Map<string, string>();

  for (const organisationId of new Set(reports.map((report) => report.organizationId))) {
    timezones.set(organisationId, (await findCalendarQuery(organisationId)).timezone);
  }
  await reconcileReportSchedules(reports, timezones);
  logger.info('Report schedules synced', { count: reports.length });
}
