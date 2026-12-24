import type { ParsedReportInput, ReportRunStatus } from '@vizibble/shared/reports';
import { and, asc, desc, eq, inArray, isNull, ne, notInArray, sql } from 'drizzle-orm';

import { db } from '@/db/client';
import { report, reportRecipient, reportRun, reportWeekday } from '@/db/schema';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

type ReportRow = typeof report.$inferSelect;
export type RunRow = typeof reportRun.$inferSelect;

/** PostgreSQL returns `time` as "HH:MM:SS"; the API uses "HH:MM". */
const toClock = (value: string) => value.slice(0, 5);

function groupBy<T, K>(rows: T[], key: (row: T) => K) {
  const groups = new Map<K, T[]>();

  for (const row of rows) {
    const list = groups.get(key(row)) ?? [];

    list.push(row);
    groups.set(key(row), list);
  }

  return groups;
}

/** Weekdays and recipients for many reports in two queries. */
async function scheduleDetails(reportIds: string[]) {
  if (reportIds.length === 0) {
    return { weekdays: new Map<string, number[]>(), recipients: new Map<string, RecipientRow[]>() };
  }
  const [weekdayRows, recipientRows] = await Promise.all([
    db
      .select()
      .from(reportWeekday)
      .where(inArray(reportWeekday.reportId, reportIds))
      .orderBy(asc(reportWeekday.weekday)),
    db
      .select()
      .from(reportRecipient)
      .where(inArray(reportRecipient.reportId, reportIds))
      .orderBy(asc(reportRecipient.kind), asc(reportRecipient.email)),
  ]);

  const weekdays = new Map<string, number[]>();

  for (const [reportId, rows] of groupBy(weekdayRows, (row) => row.reportId)) {
    weekdays.set(
      reportId,
      rows.map((row) => row.weekday),
    );
  }

  return { weekdays, recipients: groupBy(recipientRows, (row) => row.reportId) };
}

type RecipientRow = typeof reportRecipient.$inferSelect;

export type ReportWithSchedule = Omit<ReportRow, 'sendTime'> & {
  sendTime: string;
  weekdays: number[];
  recipients: { email: string; kind: 'to' | 'cc' | 'bcc' }[];
};

function withSchedule(
  row: ReportRow,
  details: Awaited<ReturnType<typeof scheduleDetails>>,
): ReportWithSchedule {
  return {
    ...row,
    sendTime: toClock(row.sendTime),
    weekdays: details.weekdays.get(row.id) ?? [],
    recipients: (details.recipients.get(row.id) ?? []).map((recipient) => ({
      email: recipient.email,
      kind: recipient.kind as 'to' | 'cc' | 'bcc',
    })),
  };
}

/** The newest run of each report, in one query. */
async function latestRuns(reportIds: string[]) {
  if (reportIds.length === 0) {
    return new Map<string, RunRow>();
  }
  const rows = await db
    .selectDistinctOn([reportRun.reportId])
    .from(reportRun)
    .where(and(inArray(reportRun.reportId, reportIds), ne(reportRun.trigger, 'test')))
    .orderBy(reportRun.reportId, desc(reportRun.createdAt));

  return new Map(rows.map((row) => [row.reportId, row]));
}

export async function listReportsQuery(organisationId: string) {
  const rows = await db
    .select()
    .from(report)
    .where(eq(report.organizationId, organisationId))
    .orderBy(asc(report.name));

  const ids = rows.map((row) => row.id);

  const [details, runs] = await Promise.all([scheduleDetails(ids), latestRuns(ids)]);

  return rows.map((row) => ({ ...withSchedule(row, details), lastRun: runs.get(row.id) ?? null }));
}

export async function findReportQuery(id: string, organisationId: string) {
  const [row] = await db
    .select()
    .from(report)
    .where(and(eq(report.id, id), eq(report.organizationId, organisationId)))
    .limit(1);

  if (!row) {
    return undefined;
  }

  const [details, runs] = await Promise.all([scheduleDetails([row.id]), latestRuns([row.id])]);

  return { ...withSchedule(row, details), lastRun: runs.get(row.id) ?? null };
}

export type ReportDetailRow = NonNullable<Awaited<ReturnType<typeof findReportQuery>>>;

/** Every enabled report, for syncing the BullMQ schedulers on worker start. */
export async function listEnabledReportsQuery() {
  const rows = await db.select().from(report).where(isNull(report.pausedAt));

  const details = await scheduleDetails(rows.map((row) => row.id));

  return rows.map((row) => withSchedule(row, details));
}

/** Pausing keeps the first pause time when the report was already paused. */
const pausedAtFor = (enabled: boolean) => (enabled ? null : sql`coalesce(${report.pausedAt}, now())`);

function reportColumns(input: ParsedReportInput) {
  return {
    name: input.name,
    subject: input.subject,
    frequency: input.frequency,
    sendTime: input.send_time,
    dayOfMonth: input.frequency === 'monthly' ? input.day_of_month : null,
    period: input.period,
    dashboardId: input.dashboard_id,
    message: input.message,
  };
}

async function insertChildren(tx: Tx, organisationId: string, reportId: string, input: ParsedReportInput) {
  const scoped = { organizationId: organisationId, reportId };

  if (input.frequency === 'weekly') {
    await tx
      .insert(reportWeekday)
      .values([...new Set(input.weekdays)].map((weekday) => ({ ...scoped, weekday })));
  }
  if (input.recipients.length > 0) {
    await tx
      .insert(reportRecipient)
      .values(input.recipients.map((recipient) => ({ id: crypto.randomUUID(), ...scoped, ...recipient })));
  }
}

export function insertReportQuery(organisationId: string, userId: string, input: ParsedReportInput) {
  return db.transaction(async (tx) => {
    const id = crypto.randomUUID();

    await tx.insert(report).values({
      id,
      organizationId: organisationId,
      createdBy: userId,
      pausedAt: input.enabled ? null : new Date(),
      ...reportColumns(input),
    });
    await insertChildren(tx, organisationId, id, input);

    return id;
  });
}

/** Saving replaces the schedule and recipients in one transaction. */
export function replaceReportQuery(id: string, organisationId: string, input: ParsedReportInput) {
  return db.transaction(async (tx) => {
    await tx
      .update(report)
      .set({ ...reportColumns(input), pausedAt: pausedAtFor(input.enabled) })
      .where(and(eq(report.id, id), eq(report.organizationId, organisationId)));
    await tx.delete(reportWeekday).where(eq(reportWeekday.reportId, id));
    await tx.delete(reportRecipient).where(eq(reportRecipient.reportId, id));
    await insertChildren(tx, organisationId, id, input);
  });
}

export async function setReportEnabledQuery(id: string, organisationId: string, enabled: boolean) {
  const [row] = await db
    .update(report)
    .set({ pausedAt: pausedAtFor(enabled) })
    .where(and(eq(report.id, id), eq(report.organizationId, organisationId)))
    .returning({ id: report.id });

  return row;
}

export async function removeReportQuery(id: string, organisationId: string) {
  const [row] = await db
    .delete(report)
    .where(and(eq(report.id, id), eq(report.organizationId, organisationId)))
    .returning({ id: report.id });

  return row;
}

export function listRunsQuery(reportId: string, organisationId: string, limit = 50) {
  return db
    .select()
    .from(reportRun)
    .where(and(eq(reportRun.reportId, reportId), eq(reportRun.organizationId, organisationId)))
    .orderBy(desc(reportRun.createdAt))
    .limit(limit);
}

export async function insertRunQuery(values: {
  organisationId: string;
  reportId: string;
  trigger: 'scheduled' | 'manual' | 'test';
  jobId?: string | null;
  requestedBy?: string | null;
}) {
  const [row] = await db
    .insert(reportRun)
    .values({
      id: crypto.randomUUID(),
      organizationId: values.organisationId,
      reportId: values.reportId,
      trigger: values.trigger,
      queueJobId: values.jobId ?? null,
      requestedBy: values.requestedBy ?? null,
    })
    .returning();

  if (!row) {
    throw new Error('The report run could not be created');
  }

  return row;
}

/** The run a BullMQ job already created, so a retried job doesn't log a second run. */
/**
 * One run per BullMQ job, however many times the job is retried or picked up by another worker.
 * The insert and the unique queue_job_id index decide the winner atomically, so there is no
 * select-then-insert window for two workers to both create a run.
 */
export async function findOrCreateJobRunQuery(values: {
  organisationId: string;
  reportId: string;
  jobId: string;
}) {
  const [created] = await db
    .insert(reportRun)
    .values({
      id: crypto.randomUUID(),
      organizationId: values.organisationId,
      reportId: values.reportId,
      queueJobId: values.jobId,
      trigger: 'scheduled',
    })
    .onConflictDoNothing({ target: reportRun.queueJobId })
    .returning();

  if (created) {
    return created;
  }

  const [existing] = await db.select().from(reportRun).where(eq(reportRun.queueJobId, values.jobId)).limit(1);

  if (!existing) {
    throw new Error('The run for this job could not be found');
  }

  return existing;
}

export async function findRunQuery(id: string) {
  const [row] = await db.select().from(reportRun).where(eq(reportRun.id, id)).limit(1);

  return row;
}

const TERMINAL_RUN_STATUSES: ReportRunStatus[] = ['sent', 'failed', 'skipped'];

/**
 * Moves a run forward. A finished run (sent, failed or skipped) never changes again, so a late
 * retry or a duplicate message cannot overwrite the outcome people have already seen.
 * Returns false when the run was already finished.
 */
export async function updateRunQuery(
  id: string,
  values: Partial<
    Pick<RunRow, 'status' | 'periodFrom' | 'periodTo' | 'recipientCount' | 'error' | 'finishedAt'>
  >,
) {
  const updated = await db
    .update(reportRun)
    .set(values)
    .where(and(eq(reportRun.id, id), notInArray(reportRun.status, TERMINAL_RUN_STATUSES)))
    .returning({ id: reportRun.id });

  return updated.length > 0;
}
