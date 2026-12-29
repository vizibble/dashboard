import { z } from 'zod';

import { defineTool, type ToolContext } from '@/mcp/server/define-tool';
import { idInput, nameOf, organisationIdInput, resolveOrganisation } from '@/mcp/server/results';
import {
  defaultReportPeriod,
  reportFrequencies,
  reportPeriods,
  type ReportSummary,
} from '@/mcp/upstream/schemas';

/**
 * Scheduled email reports. Reads are open to anyone with report access. Reports created
 * here are emailed only to the person asking: the main server enforces that, so a model
 * steered by hostile text still cannot send data to another inbox. Edits go through a
 * patch that keeps the saved recipients untouched.
 */

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function scheduleText(report: {
  frequency: ReportSummary['frequency'];
  send_time: string;
  weekdays: number[];
  day_of_month: number | null;
}) {
  if (report.frequency === 'daily') {
    return `daily at ${report.send_time}`;
  }
  if (report.frequency === 'weekly') {
    return `weekly on ${report.weekdays.map((d) => WEEKDAYS[d]).join(', ')} at ${report.send_time}`;
  }

  return `monthly on day ${report.day_of_month} at ${report.send_time}`;
}

const periodText = (period: string) => period.replaceAll('_', ' ');

async function reportName(ctx: ToolContext, organisationId: string, reportId: string) {
  try {
    return (await ctx.api.report(ctx.delegation, organisationId, reportId)).name;
  } catch {
    return 'this report';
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
    'Describes one report: schedule, period, recipients, the dashboard it emails and its message. It does not return the data itself; use the telemetry tools for values.',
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
      dashboard_id: r.dashboard_id,
      message: r.message,
    };
  },
});

const dashboardInput = idInput('Dashboard').describe(
  'The dashboard the email shows. Use list_dashboards to find it.',
);

const messageInput = z.string().trim().max(2000).describe('Optional note shown above the dashboard.');

const createReport = defineTool({
  name: 'create_report',
  title: 'Create report',
  access: 'write',
  description:
    "Creates a scheduled email report that emails one dashboard's widgets for the period. It is emailed ONLY to the user asking (other recipients must be added in the Vizibble dashboard). Choose the period to suit the schedule if the user doesn't say: daily → yesterday, weekly → previous_week, monthly → previous_month. Resolve the dashboard name to its id first.",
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
      dashboard_id: dashboardInput,
      message: messageInput.optional(),
    })
    .strict()
    .refine((v) => v.frequency !== 'weekly' || (v.weekdays?.length ?? 0) > 0, {
      message: 'A weekly report needs weekdays.',
    })
    .refine((v) => v.frequency !== 'monthly' || v.day_of_month !== undefined, {
      message: 'A monthly report needs day_of_month.',
    }),
  async describe(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    const me = await ctx.api.me(ctx.delegation);

    return `Create ${scheduleText({
      frequency: input.frequency,
      send_time: input.send_time,
      weekdays: input.weekdays ?? [],
      day_of_month: input.day_of_month ?? null,
    })} report "${input.name}": dashboard "${await nameOf('dashboard', ctx, organisationId, input.dashboard_id)}" for ${periodText(input.period ?? defaultReportPeriod[input.frequency])}, emailed to you (${me.user.email}).`;
  },
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    const me = await ctx.api.me(ctx.delegation);

    const report = await ctx.api.createReport(ctx.delegation, organisationId, {
      name: input.name,
      subject: input.subject ?? `${input.name}: {{period}}`,
      frequency: input.frequency,
      send_time: input.send_time,
      weekdays: input.weekdays ?? [],
      day_of_month: input.day_of_month ?? null,
      period: input.period ?? defaultReportPeriod[input.frequency],
      recipients: [{ email: me.user.email, kind: 'to' }],
      dashboard_id: input.dashboard_id,
      message: input.message ?? null,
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

const updateReport = defineTool({
  name: 'update_report',
  title: 'Edit report',
  access: 'write',
  description:
    "Changes an existing report's name, subject, schedule, period, dashboard or message. Send only what changes. Recipients never change here (use the Vizibble dashboard).",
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
      dashboard_id: dashboardInput.optional(),
      message: messageInput.nullable().optional(),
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
        v.dashboard_id ||
        v.message !== undefined,
      { message: 'Say what to change.' },
    ),
  async describe(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    const report = await ctx.api.report(ctx.delegation, organisationId, input.report_id);

    const { frequency, send_time, weekdays, day_of_month } = input;

    const parts = [
      input.name && `rename to "${input.name}"`,
      input.subject && `subject "${input.subject}"`,
      (frequency || send_time || weekdays || day_of_month !== undefined) &&
        `send it ${scheduleText({
          frequency: frequency ?? report.frequency,
          send_time: send_time ?? report.send_time,
          weekdays: weekdays ?? report.weekdays,
          day_of_month: day_of_month ?? report.day_of_month,
        })} instead of ${scheduleText(report)}`,
      input.period && `cover ${periodText(input.period)}`,
      input.dashboard_id &&
        `show dashboard "${await nameOf('dashboard', ctx, organisationId, input.dashboard_id)}"`,
      input.message !== undefined && 'change the message',
    ].filter(Boolean);

    return `Edit report "${report.name}": ${parts.join(', ')}. Its recipients stay the same.`;
  },
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    const { organisation_id: _org, report_id, ...changes } = input;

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
      note: 'Delivery takes a moment. Use list_reports to confirm.',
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

const duplicateReport = defineTool({
  name: 'duplicate_report',
  title: 'Copy report',
  access: 'write',
  description:
    'Copies a report with its schedule, dashboard and recipients. The copy is switched off; change it with update_report, then set_report_enabled.',
  input: z.object({ organisation_id: organisationIdInput, report_id: idInput('Report') }).strict(),
  async describe(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    return `Copy report "${await reportName(ctx, organisationId, input.report_id)}". The copy keeps its recipients and stays off until someone turns it on.`;
  },
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    const report = await ctx.api.duplicateReport(ctx.delegation, organisationId, input.report_id);

    return { created: { id: report.id, name: report.name, enabled: report.enabled } };
  },
});

export const tools = [
  listReports,
  getReport,
  createReport,
  duplicateReport,
  updateReport,
  setReportEnabled,
  sendReportNow,
  deleteReport,
];
