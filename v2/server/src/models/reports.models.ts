import type {
  ParsedReportInput,
  ReportBlock,
  ReportBlockSource,
  ReportMetricItem,
  ReportRunStatus,
} from '@vizibble/shared/reports';
import { and, asc, desc, eq, inArray, notInArray } from 'drizzle-orm';

import { db } from '@/db/client';
import {
  report,
  reportBlock,
  reportBlockMetric,
  reportBlockSource,
  reportRecipient,
  reportRun,
  reportWeekday,
} from '@/db/schema';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

type ReportRow = typeof report.$inferSelect;
export type RunRow = typeof reportRun.$inferSelect;
type BlockRow = typeof reportBlock.$inferSelect;
type SourceRow = typeof reportBlockSource.$inferSelect;
type MetricRow = typeof reportBlockMetric.$inferSelect;

/** A block as stored, with its sources and metrics, in the shape the API and renderer use. */
type StoredBlock = ReportBlock & { id: string };

/** PostgreSQL returns `time` as "HH:MM:SS"; the API uses "HH:MM". */
const toClock = (value: string) => value.slice(0, 5);

function toSource(row: SourceRow) {
  return {
    device_id: row.deviceId,
    location_id: row.locationId,
    template_id: row.templateId,
    include_child_locations: row.includeChildLocations,
  };
}

function toMetric(row: MetricRow): ReportMetricItem {
  return {
    label: row.label,
    metric_key: row.metricKey,
    aggregation: row.aggregation as ReportMetricItem['aggregation'],
    decimals: row.decimals,
    compare_previous: row.comparePrevious,
  };
}

type Align = 'left' | 'center' | 'right';

/** Rebuilds the typed block from its columns. Unused columns are ignored. */
function toBlock(row: BlockRow, sources: SourceRow[], metrics: MetricRow[]): StoredBlock {
  const id = row.id;

  const align = (row.align ?? 'left') as Align;

  const data = { sources: sources.map(toSource) };

  switch (row.type) {
    case 'heading':
      return { id, type: 'heading', text: row.text ?? '', level: row.level ?? 2, align };
    case 'text':
      return { id, type: 'text', html: row.html ?? '' };
    case 'kpi':
      return { id, type: 'kpi', title: row.title, ...data, items: metrics.map(toMetric) };
    case 'table':
      return { id, type: 'table', title: row.title, ...data, items: metrics.map(toMetric) };
    case 'chart':
      return {
        id,
        type: 'chart',
        title: row.title,
        chart_type: (row.chartType ?? 'line') as 'line' | 'area' | 'bar',
        metric_key: row.metricKey ?? '',
        aggregation: (row.aggregation ?? 'avg') as 'avg' | 'min' | 'max' | 'sum' | 'count',
        bucket_size: (row.bucketSize ?? 'auto') as StoredChartBucket,
        split_by_device: row.splitByDevice ?? false,
        color: row.color,
        show_data_table: row.showDataTable ?? false,
        decimals: row.decimals,
        ...data,
      };
    case 'device_status':
      return { id, type: 'device_status', title: row.title, show_devices: row.showDevices ?? true, ...data };
    case 'button':
      return { id, type: 'button', text: row.text ?? '', link_url: row.linkUrl ?? '', align };
    case 'spacer':
      return { id, type: 'spacer', height: row.height ?? 24 };
    default:
      return { id, type: 'divider' };
  }
}

type StoredChartBucket = Extract<ReportBlock, { type: 'chart' }>['bucket_size'];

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
    .where(inArray(reportRun.reportId, reportIds))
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

  const [details, runs, blocks] = await Promise.all([
    scheduleDetails([row.id]),
    latestRuns([row.id]),
    listBlocksQuery(row.id),
  ]);

  return { ...withSchedule(row, details), lastRun: runs.get(row.id) ?? null, blocks };
}

export type ReportDetailRow = NonNullable<Awaited<ReturnType<typeof findReportQuery>>>;

async function listBlocksQuery(reportId: string): Promise<StoredBlock[]> {
  const blocks = await db
    .select()
    .from(reportBlock)
    .where(eq(reportBlock.reportId, reportId))
    .orderBy(asc(reportBlock.position));

  const ids = blocks.map((block) => block.id);

  if (ids.length === 0) {
    return [];
  }
  const [sources, metrics] = await Promise.all([
    db.select().from(reportBlockSource).where(inArray(reportBlockSource.blockId, ids)),
    db
      .select()
      .from(reportBlockMetric)
      .where(inArray(reportBlockMetric.blockId, ids))
      .orderBy(asc(reportBlockMetric.position)),
  ]);

  const sourcesBy = groupBy(sources, (row) => row.blockId);

  const metricsBy = groupBy(metrics, (row) => row.blockId);

  return blocks.map((block) => toBlock(block, sourcesBy.get(block.id) ?? [], metricsBy.get(block.id) ?? []));
}

/** Every enabled report, for syncing the BullMQ schedulers on worker start. */
export async function listEnabledReportsQuery() {
  const rows = await db.select().from(report).where(eq(report.enabled, true));

  const details = await scheduleDetails(rows.map((row) => row.id));

  return rows.map((row) => withSchedule(row, details));
}

function reportColumns(input: ParsedReportInput) {
  return {
    name: input.name,
    subject: input.subject,
    emailTitle: input.email_title,
    previewText: input.preview_text,
    senderName: input.sender_name,
    enabled: input.enabled,
    frequency: input.frequency,
    sendTime: input.send_time,
    dayOfMonth: input.frequency === 'monthly' ? input.day_of_month : null,
    period: input.period,
    brandColor: input.brand_color,
    footerText: input.footer_text,
  };
}

/** The block's own columns; everything a type doesn't use stays null. */
function blockColumns(block: ReportBlock): Partial<typeof reportBlock.$inferInsert> {
  switch (block.type) {
    case 'heading':
      return { text: block.text, level: block.level, align: block.align };
    case 'text':
      return { html: block.html };
    case 'kpi':
    case 'table':
      return { title: block.title ?? null };
    case 'chart':
      return {
        title: block.title ?? null,
        chartType: block.chart_type,
        metricKey: block.metric_key,
        aggregation: block.aggregation,
        bucketSize: block.bucket_size,
        splitByDevice: block.split_by_device,
        color: block.color ?? null,
        showDataTable: block.show_data_table,
        decimals: block.decimals ?? null,
      };
    case 'device_status':
      return { title: block.title ?? null, showDevices: block.show_devices };
    case 'button':
      return { text: block.text, linkUrl: block.link_url, align: block.align };
    case 'spacer':
      return { height: block.height };
    case 'divider':
      return {};
  }
}

function blockSources(block: ReportBlock): ReportBlockSource[] {
  return 'sources' in block ? block.sources : [];
}

function blockMetrics(block: ReportBlock): ReportMetricItem[] {
  return block.type === 'kpi' || block.type === 'table' ? block.items : [];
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
  if (input.blocks.length === 0) {
    return;
  }

  const blocks = input.blocks.map((block, position) => ({ id: crypto.randomUUID(), position, block }));

  await tx.insert(reportBlock).values(
    blocks.map(({ id, position, block }) => ({
      id,
      ...scoped,
      position,
      type: block.type,
      ...blockColumns(block),
    })),
  );

  const sources = blocks.flatMap(({ id, block }) =>
    blockSources(block).map((source) => ({
      id: crypto.randomUUID(),
      organizationId: organisationId,
      blockId: id,
      deviceId: source.device_id ?? null,
      locationId: source.location_id ?? null,
      templateId: source.template_id ?? null,
      includeChildLocations: source.include_child_locations ?? true,
    })),
  );

  if (sources.length > 0) {
    await tx.insert(reportBlockSource).values(sources);
  }

  const metrics = blocks.flatMap(({ id, block }) =>
    blockMetrics(block).map((item, position) => ({
      id: crypto.randomUUID(),
      organizationId: organisationId,
      blockId: id,
      position,
      label: item.label ?? null,
      metricKey: item.metric_key,
      aggregation: item.aggregation,
      decimals: item.decimals ?? null,
      comparePrevious: item.compare_previous,
    })),
  );

  if (metrics.length > 0) {
    await tx.insert(reportBlockMetric).values(metrics);
  }
}

export function insertReportQuery(organisationId: string, userId: string, input: ParsedReportInput) {
  return db.transaction(async (tx) => {
    const id = crypto.randomUUID();

    await tx.insert(report).values({
      id,
      organizationId: organisationId,
      createdBy: userId,
      ...reportColumns(input),
    });
    await insertChildren(tx, organisationId, id, input);

    return id;
  });
}

/** Saving replaces the schedule, recipients and blocks in one transaction. */
export function replaceReportQuery(id: string, organisationId: string, input: ParsedReportInput) {
  return db.transaction(async (tx) => {
    await tx
      .update(report)
      .set(reportColumns(input))
      .where(and(eq(report.id, id), eq(report.organizationId, organisationId)));
    // Sources and metrics cascade with their blocks.
    await tx.delete(reportBlock).where(eq(reportBlock.reportId, id));
    await tx.delete(reportWeekday).where(eq(reportWeekday.reportId, id));
    await tx.delete(reportRecipient).where(eq(reportRecipient.reportId, id));
    await insertChildren(tx, organisationId, id, input);
  });
}

export async function setReportEnabledQuery(id: string, organisationId: string, enabled: boolean) {
  const [row] = await db
    .update(report)
    .set({ enabled })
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
      jobId: values.jobId ?? null,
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
 * The insert and the unique job_id index decide the winner atomically, so there is no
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
      jobId: values.jobId,
      trigger: 'scheduled',
    })
    .onConflictDoNothing({ target: reportRun.jobId })
    .returning();

  if (created) {
    return created;
  }

  const [existing] = await db.select().from(reportRun).where(eq(reportRun.jobId, values.jobId)).limit(1);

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
