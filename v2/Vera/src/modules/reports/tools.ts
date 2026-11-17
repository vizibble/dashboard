import { z } from 'zod';

import { defineTool, ToolError, type ToolContext } from '@/mcp/define-tool';
import { idInput, metricKeyInput, organisationIdInput, resolveOrganisation } from '@/mcp/results';
import {
  defaultReportPeriod,
  reportFrequencies,
  reportPeriods,
  type ReportSummary,
} from '@/upstream/schemas';

/**
 * Scheduled email reports. Reads are open to anyone with report access. Reports created
 * here are emailed only to the person asking: the main server enforces that, so a model
 * steered by hostile text still cannot send data to another inbox. Edits go through a
 * patch that keeps the saved recipients and branding untouched.
 */

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function scheduleText(report: {
  frequency: ReportSummary['frequency'];
  send_time: string;
  weekdays: number[];
  day_of_month: number | null;
}) {
  if (report.frequency === 'daily') return `daily at ${report.send_time}`;
  if (report.frequency === 'weekly')
    return `weekly on ${report.weekdays.map((d) => WEEKDAYS[d]).join(', ')} at ${report.send_time}`;
  return `monthly on day ${report.day_of_month} at ${report.send_time}`;
}

async function reportName(ctx: ToolContext, organisationId: string, reportId: string) {
  try {
    return (await ctx.api.report(ctx.delegation, organisationId, reportId)).name;
  } catch {
    return 'this report';
  }
}

type SavedBlock = Awaited<ReturnType<ToolContext['api']['report']>>['blocks'][number];

/** What a block shows, in words: its title and the metrics it reads (never raw settings). */
function describeBlock(block: SavedBlock) {
  switch (block.type) {
    case 'heading':
      return { type: block.type, title: block.text };
    case 'kpi':
    case 'table':
      return {
        type: block.type,
        title: block.title,
        metrics: block.items.map((i) => `${i.aggregation} of ${i.metric_key}`),
      };
    case 'chart':
      return {
        type: block.type,
        title: block.title,
        metrics: [`${block.aggregation} of ${block.metric_key}`],
      };
    default:
      return {
        type: block.type,
        title: 'title' in block ? (block.title ?? null) : null,
      };
  }
}

const listReports = defineTool({
  name: 'list_reports',
  title: 'List reports',
  description:
    'Lists the scheduled email reports in the organisation: schedule, period covered, whether each is enabled, recipient count, next send time and the status of the last run.',
  input: z.object({ organisation_id: organisationIdInput }).strict(),
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);
    const reports = await ctx.api.reports(ctx.delegation, organisationId);
    return {
      reports: reports.map((r) => ({
        id: r.id,
        name: r.name,
        enabled: r.enabled,
        schedule: scheduleText(r),
        covers: r.period,
        recipient_count: r.recipients.length,
        next_send: r.next_run_at?.toISOString() ?? null,
        last_run: r.last_run && {
          status: r.last_run.status,
          at: r.last_run.created_at.toISOString(),
          error: r.last_run.error,
        },
      })),
    };
  },
});

const getReport = defineTool({
  name: 'get_report',
  title: 'Report details',
  description:
    'Describes one report: schedule, period, recipients and what each block shows (metrics and calculations). It does not return the data itself; use the telemetry tools for values.',
  input: z
    .object({
      organisation_id: organisationIdInput,
      report_id: idInput('Report'),
    })
    .strict(),
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);
    const r = await ctx.api.report(ctx.delegation, organisationId, input.report_id);
    return {
      id: r.id,
      name: r.name,
      subject: r.subject,
      enabled: r.enabled,
      schedule: scheduleText(r),
      covers: r.period,
      recipients: r.recipients.map((x) => x.email),
      next_send: r.next_run_at?.toISOString() ?? null,
      blocks: r.blocks.map(describeBlock),
    };
  },
});

const listReportRuns = defineTool({
  name: 'list_report_runs',
  title: 'Report run history',
  description:
    "Recent sends of a report (newest first): when, whether it was sent, skipped or failed, and the error if any. Use for 'did the daily report go out'.",
  input: z
    .object({
      organisation_id: organisationIdInput,
      report_id: idInput('Report'),
    })
    .strict(),
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);
    const runs = await ctx.api.reportRuns(ctx.delegation, organisationId, input.report_id);
    return {
      runs: runs.slice(0, 10).map((r) => ({
        at: r.created_at.toISOString(),
        trigger: r.trigger,
        status: r.status,
        recipients: r.recipient_count,
        period_from: r.period_from?.toISOString() ?? null,
        period_to: r.period_to?.toISOString() ?? null,
        error: r.error,
      })),
    };
  },
});

const sourceFields = {
  device_ids: z.array(z.uuid()).max(20).optional(),
  location_ids: z
    .array(z.uuid())
    .max(10)
    .optional()
    .describe('Includes sub-locations. Omit both for every device.'),
};

const metricItem = z
  .object({
    metric_key: metricKeyInput,
    aggregation: z.enum(['latest', 'avg', 'min', 'max', 'sum', 'count']),
    label: z.string().trim().max(60).optional(),
  })
  .strict();

const title = z.string().trim().max(120).optional();

const blockInput = z.discriminatedUnion('type', [
  z
    .object({
      type: z.literal('heading'),
      text: z.string().trim().min(1).max(200),
    })
    .strict(),
  z
    .object({
      type: z.literal('kpi'),
      title,
      ...sourceFields,
      items: z.array(metricItem).min(1).max(4),
    })
    .strict(),
  z
    .object({
      type: z.literal('chart'),
      title,
      chart_type: z.enum(['line', 'area', 'bar']).default('line'),
      metric_key: metricKeyInput,
      aggregation: z.enum(['avg', 'min', 'max', 'sum', 'count']).default('avg'),
      ...sourceFields,
    })
    .strict(),
  z
    .object({
      type: z.literal('table'),
      title,
      ...sourceFields,
      items: z.array(metricItem).min(1).max(4).describe('One column per metric, one row per device.'),
    })
    .strict(),
  z.object({ type: z.literal('device_status'), title, ...sourceFields }).strict(),
]);

type BlockInput = z.infer<typeof blockInput>;

function sourcesOf(input: { device_ids?: string[]; location_ids?: string[] }) {
  return [
    ...(input.device_ids ?? []).map((device_id) => ({ device_id })),
    ...(input.location_ids ?? []).map((location_id) => ({
      location_id,
      include_child_locations: true,
    })),
  ];
}

function toMainBlock(block: BlockInput) {
  switch (block.type) {
    case 'heading':
      return { type: 'heading', text: block.text };
    case 'kpi':
    case 'table':
      return {
        type: block.type,
        title: block.title ?? null,
        sources: sourcesOf(block),
        items: block.items.map((item) => ({
          metric_key: item.metric_key,
          aggregation: item.aggregation,
          label: item.label ?? null,
          compare_previous: true,
        })),
      };
    case 'chart':
      return {
        type: 'chart',
        title: block.title ?? null,
        chart_type: block.chart_type,
        metric_key: block.metric_key,
        aggregation: block.aggregation,
        sources: sourcesOf(block),
      };
    case 'device_status':
      return {
        type: 'device_status',
        title: block.title ?? null,
        sources: sourcesOf(block),
      };
  }
}

const createReport = defineTool({
  name: 'create_report',
  title: 'Create report',
  access: 'write',
  description:
    "Creates a scheduled email report made of headings, KPI cards, charts, tables and device-status blocks. It is emailed ONLY to the user asking (other recipients must be added in the Vizibble dashboard). Choose the period to suit the schedule if the user doesn't say: daily → yesterday, weekly → previous_week, monthly → previous_month. Resolve device and location names to ids first.",
  input: z
    .object({
      organisation_id: organisationIdInput,
      name: z.string().trim().min(1).max(160),
      frequency: z.enum(reportFrequencies),
      send_time: z
        .string()
        .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
        .describe("24-hour HH:MM in the organisation's timezone, e.g. 07:30."),
      weekdays: z
        .array(z.number().int().min(0).max(6))
        .max(7)
        .optional()
        .describe('Weekly only: 0 = Sunday … 6 = Saturday.'),
      day_of_month: z.number().int().min(1).max(28).optional().describe('Monthly only.'),
      period: z.enum(reportPeriods).optional(),
      subject: z.string().trim().max(200).optional().describe('Defaults to the name and period.'),
      blocks: z.array(blockInput).min(1).max(20),
    })
    .strict()
    .refine((v) => v.frequency !== 'weekly' || (v.weekdays?.length ?? 0) > 0, {
      message: 'A weekly report needs weekdays.',
    })
    .refine((v) => v.frequency !== 'monthly' || v.day_of_month !== undefined, {
      message: 'A monthly report needs day_of_month.',
    }),
  async describe(input, ctx) {
    const me = await ctx.api.me(ctx.delegation);
    return `Create ${scheduleText({
      frequency: input.frequency,
      send_time: input.send_time,
      weekdays: input.weekdays ?? [],
      day_of_month: input.day_of_month ?? null,
    })} report "${input.name}" with ${input.blocks.length} block(s), emailed to you (${me.user.email}).`;
  },
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);
    const me = await ctx.api.me(ctx.delegation);
    const report = await ctx.api.createReport(ctx.delegation, organisationId, {
      name: input.name,
      subject: input.subject ?? `${input.name}: {{period}}`,
      email_title: input.name,
      frequency: input.frequency,
      send_time: input.send_time,
      weekdays: input.weekdays ?? [],
      day_of_month: input.day_of_month ?? null,
      period: input.period ?? defaultReportPeriod[input.frequency],
      recipients: [{ email: me.user.email, kind: 'to' }],
      blocks: input.blocks.map(toMainBlock),
    });
    return {
      created: {
        id: report.id,
        name: report.name,
        schedule: scheduleText(report),
        next_send: report.next_run_at?.toISOString() ?? null,
        emailed_to: me.user.email,
      },
    };
  },
});

const SAFE_BLOCKS = new Set(['heading', 'kpi', 'chart', 'table', 'device_status', 'divider', 'spacer']);

const updateReport = defineTool({
  name: 'update_report',
  title: 'Edit report',
  access: 'write',
  description:
    "Changes an existing report's name, subject, schedule, period or blocks. Send only what changes. Recipients never change here (use the Vizibble dashboard). Sending blocks REPLACES all of the report's blocks, so call get_report first and include every block to keep. Resolve device and location names to ids first.",
  input: z
    .object({
      organisation_id: organisationIdInput,
      report_id: idInput('Report'),
      name: z.string().trim().min(1).max(160).optional(),
      subject: z.string().trim().min(1).max(200).optional(),
      frequency: z.enum(reportFrequencies).optional(),
      send_time: z
        .string()
        .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
        .optional()
        .describe("24-hour HH:MM in the organisation's timezone."),
      weekdays: z
        .array(z.number().int().min(0).max(6))
        .max(7)
        .optional()
        .describe('Weekly only: 0 = Sunday … 6 = Saturday.'),
      day_of_month: z.number().int().min(1).max(28).optional(),
      period: z.enum(reportPeriods).optional(),
      blocks: z.array(blockInput).min(1).max(20).optional(),
    })
    .strict()
    .refine(
      (v) =>
        v.name ||
        v.subject ||
        v.frequency ||
        v.send_time ||
        v.weekdays ||
        v.day_of_month !== undefined ||
        v.period ||
        v.blocks,
      { message: 'Say what to change.' },
    ),
  async describe(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);
    const name = await reportName(ctx, organisationId, input.report_id);
    const parts = [
      input.name && `rename to "${input.name}"`,
      input.subject && 'change the subject',
      (input.frequency || input.send_time || input.weekdays || input.day_of_month !== undefined) &&
        'change the schedule',
      input.period && `cover ${input.period}`,
      input.blocks && `replace its blocks with ${input.blocks.length} new one(s)`,
    ].filter(Boolean);
    return `Edit report "${name}": ${parts.join(', ')}. Its recipients stay the same.`;
  },
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);
    const { organisation_id: _org, report_id, blocks, ...rest } = input;
    if (blocks) {
      const current = await ctx.api.report(ctx.delegation, organisationId, report_id);
      if (current.blocks.some((b) => !SAFE_BLOCKS.has(b.type)))
        throw new ToolError(
          'invalid_input',
          "This report has blocks that can only be edited in the Vizibble dashboard, so its blocks can't be replaced here. Other settings can still be changed.",
        );
    }
    const changes: Record<string, unknown> = { ...rest };
    if (blocks) changes.blocks = blocks.map(toMainBlock);
    const report = await ctx.api.updateReport(ctx.delegation, organisationId, report_id, changes);
    return {
      updated: {
        id: report.id,
        name: report.name,
        schedule: scheduleText(report),
        covers: report.period,
        next_send: report.next_run_at?.toISOString() ?? null,
      },
    };
  },
});

const setReportEnabled = defineTool({
  name: 'set_report_enabled',
  title: 'Pause or resume report',
  access: 'write',
  description: 'Pauses a report (stops its scheduled emails) or resumes it. Nothing is deleted.',
  input: z
    .object({
      organisation_id: organisationIdInput,
      report_id: idInput('Report'),
      enabled: z.boolean().describe('true resumes, false pauses.'),
    })
    .strict(),
  async describe(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);
    const name = await reportName(ctx, organisationId, input.report_id);
    return input.enabled
      ? `Resume report "${name}": it will email its recipients on schedule again.`
      : `Pause report "${name}": it stops emailing until resumed.`;
  },
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);
    const report = await ctx.api.setReportEnabled(
      ctx.delegation,
      organisationId,
      input.report_id,
      input.enabled,
    );
    return {
      updated: { id: report.id, name: report.name, enabled: report.enabled },
    };
  },
});

const sendReportNow = defineTool({
  name: 'send_report_now',
  title: 'Send report now',
  access: 'write',
  description:
    'Emails a report to its current recipients immediately, outside its schedule. It cannot change who receives it. Limited to a few sends per hour.',
  input: z
    .object({
      organisation_id: organisationIdInput,
      report_id: idInput('Report'),
    })
    .strict(),
  async describe(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);
    const report = await ctx.api.report(ctx.delegation, organisationId, input.report_id);
    const shown = report.recipients.slice(0, 5).map((r) => r.email);
    const more = report.recipients.length - shown.length;
    return `Email report "${report.name}" now to ${report.recipients.length} recipient(s): ${shown.join(', ')}${more > 0 ? ` and ${more} more` : ''}.`;
  },
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);
    const run = await ctx.api.sendReport(ctx.delegation, organisationId, input.report_id);
    return {
      queued: { status: run.status, recipients: run.recipient_count },
      note: 'Delivery takes a moment. Use list_report_runs to confirm.',
    };
  },
});

const deleteReport = defineTool({
  name: 'delete_report',
  title: 'Delete report',
  access: 'write',
  description:
    'Permanently deletes a report, its schedule and its run history. Telemetry is not affected. Offer set_report_enabled (pause) first if the user may want it back.',
  input: z
    .object({
      organisation_id: organisationIdInput,
      report_id: idInput('Report'),
    })
    .strict(),
  async describe(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);
    return `Permanently delete report "${await reportName(ctx, organisationId, input.report_id)}" and its schedule.`;
  },
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);
    await ctx.api.deleteReport(ctx.delegation, organisationId, input.report_id);
    return { deleted: input.report_id };
  },
});

export const tools = [
  listReports,
  getReport,
  listReportRuns,
  createReport,
  updateReport,
  setReportEnabled,
  sendReportNow,
  deleteReport,
];
