import { reportCronPattern, type ReportFrequency } from '@vizibble/shared/reports';
import { CronExpressionParser } from 'cron-parser';

import type { ReportRunJob } from '@/lib/email/email';
import { listReportsQuery } from '@/models/reports.models';
import { emailQueue } from '@/queues/email.queue';

type ReportSchedule = {
  id: string;
  organizationId: string;
  enabled: boolean;
  frequency: string;
  sendTime: string;
  weekdays: number[];
  dayOfMonth: number | null;
};

const SCHEDULER_PREFIX = 'report:';

const schedulerId = (reportId: string) => `${SCHEDULER_PREFIX}${reportId}`;

// Report runs fetch and render data, so they retry less eagerly than auth emails and keep a
// short history for debugging; the queue's defaults suit one-time links instead.
const RUN_OPTIONS = {
  attempts: 3,
  backoff: { type: 'exponential', delay: 30_000 },
  removeOnComplete: { count: 500 },
  removeOnFail: { age: 7 * 24 * 60 * 60 },
};

function cronOf(schedule: ReportSchedule) {
  return reportCronPattern({
    frequency: schedule.frequency as ReportFrequency,
    send_time: schedule.sendTime,
    weekdays: schedule.weekdays,
    day_of_month: schedule.dayOfMonth,
  });
}

/** When the report next goes out, or null while it is paused. */
export function nextRunAt(schedule: ReportSchedule, timezone: string, from = new Date()): Date | null {
  if (!schedule.enabled) {
    return null;
  }

  return CronExpressionParser.parse(cronOf(schedule), { tz: timezone, currentDate: from }).next().toDate();
}

/**
 * One BullMQ job scheduler per enabled report, firing in the report's own timezone. BullMQ
 * creates exactly one job per tick however many workers run, so a slot is never sent twice.
 */
export async function syncReportSchedule(schedule: ReportSchedule, timezone: string) {
  if (!schedule.enabled) {
    await removeReportSchedule(schedule.id);

    return;
  }
  const job: ReportRunJob = {
    type: 'report-run',
    reportId: schedule.id,
    organisationId: schedule.organizationId,
    trigger: 'scheduled',
  };

  await emailQueue.upsertJobScheduler(
    schedulerId(schedule.id),
    { pattern: cronOf(schedule), tz: timezone },
    { name: 'report-run', data: job, opts: RUN_OPTIONS },
  );
}

export async function removeReportSchedule(reportId: string) {
  await emailQueue.removeJobScheduler(schedulerId(reportId));
}

/**
 * Schedulers live in Redis and the database is the source of truth, so the worker rebuilds
 * them on start: paused or deleted reports lose theirs, enabled ones get theirs back.
 */
export async function reconcileReportSchedules(schedules: ReportSchedule[], timezones: Map<string, string>) {
  const wanted = new Set(schedules.map((schedule) => schedulerId(schedule.id)));

  const existing = await emailQueue.getJobSchedulers();

  await Promise.all(
    existing
      .filter((scheduler) => scheduler.key.startsWith(SCHEDULER_PREFIX) && !wanted.has(scheduler.key))
      .map((scheduler) => emailQueue.removeJobScheduler(scheduler.key)),
  );
  await Promise.all(
    schedules.map((schedule) =>
      syncReportSchedule(schedule, timezones.get(schedule.organizationId) ?? 'UTC'),
    ),
  );
}

export async function enqueueReportRun(job: Omit<ReportRunJob, 'type'>) {
  await emailQueue.add('report-run', { type: 'report-run', ...job }, RUN_OPTIONS);
}

/** Moves every enabled report of an organisation onto its new timezone. */
export async function resyncOrganisationReportSchedules(organisationId: string, timezone: string) {
  const reports = await listReportsQuery(organisationId);

  await Promise.all(
    reports.map((report) =>
      report.enabled ? syncReportSchedule(report, timezone) : removeReportSchedule(report.id),
    ),
  );
}
