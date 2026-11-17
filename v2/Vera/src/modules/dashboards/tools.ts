import { z } from 'zod';

import { defineTool, ToolError } from '@/mcp/define-tool';
import {
  idInput,
  metricKeyInput,
  nameInput,
  nameOf,
  organisationIdInput,
  resolveOrganisation,
  timeRangeInput,
} from '@/mcp/results';
import { dashboardScopes, widgetTypes, type WidgetType } from '@/upstream/schemas';

export const listDashboards = defineTool({
  name: 'list_dashboards',
  title: 'List dashboards',
  description:
    'Lists the dashboards the user can see in the organisation (shared ones and their own private ones).',
  input: z.object({ organisation_id: organisationIdInput }).strict(),
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);
    const dashboards = await ctx.api.dashboards(ctx.delegation, organisationId);
    return {
      dashboards: dashboards.map((d) => ({
        id: d.id,
        name: d.name,
        description: d.description,
        scope: d.scope,
        is_default: d.is_default,
      })),
    };
  },
});

export const getDashboardSummary = defineTool({
  name: 'get_dashboard_summary',
  title: 'Dashboard summary',
  description:
    "Describes a dashboard: its scope, time range and each widget's metric and calculation. Use the telemetry tools to get the actual values.",
  input: z
    .object({
      organisation_id: organisationIdInput,
      dashboard_id: idInput('Dashboard'),
    })
    .strict(),
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);
    const d = await ctx.api.dashboard(ctx.delegation, organisationId, input.dashboard_id);
    return {
      id: d.id,
      name: d.name,
      description: d.description,
      scope: d.scope,
      time_range: d.time_range,
      widgets: d.widgets.map((w) => ({
        title: w.title,
        type: w.type,
        metric_key: w.metric_key,
        aggregation: w.aggregation,
        time_range: w.time_range ?? d.time_range,
        device_ids: w.sources.flatMap((s) => (s.device_id ? [s.device_id] : [])),
        location_ids: w.sources.flatMap((s) => (s.location_id ? [s.location_id] : [])),
      })),
    };
  },
});

export const createDashboard = defineTool({
  name: 'create_dashboard',
  title: 'Create dashboard',
  access: 'write',
  description:
    "Creates a dashboard for the whole organisation, one location, one device, or every device of one template. Shared with the organisation unless visibility is 'private'. Add charts with add_dashboard_widget.",
  input: z
    .object({
      organisation_id: organisationIdInput,
      name: nameInput,
      description: z.string().trim().max(2000).optional(),
      scope: z.enum(dashboardScopes),
      location_id: z.uuid().optional(),
      device_id: z.uuid().optional(),
      template_id: z.uuid().optional(),
      time_range: timeRangeInput.default('24h'),
      visibility: z.enum(['organisation', 'private']).default('organisation'),
    })
    .strict()
    .refine(
      (v) =>
        (v.scope === 'location') === Boolean(v.location_id) &&
        (v.scope === 'device') === Boolean(v.device_id) &&
        (v.scope === 'template') === Boolean(v.template_id),
      {
        message:
          'A location dashboard needs location_id, a device dashboard device_id, a template dashboard template_id; an organisation dashboard needs none.',
      },
    ),
  async describe(input) {
    return `Create ${input.visibility === 'private' ? 'private' : 'shared'} dashboard "${input.name}" (${input.scope}, ${input.time_range}).`;
  },
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);
    const dashboard = await ctx.api.createDashboard(ctx.delegation, organisationId, {
      name: input.name,
      description: input.description ?? null,
      scope: input.scope,
      location_id: input.location_id,
      device_id: input.device_id,
      template_id: input.template_id,
      time_range: input.time_range,
      visibility: input.visibility,
    });
    return { created: { id: dashboard.id, name: dashboard.name } };
  },
});

export const updateDashboard = defineTool({
  name: 'update_dashboard',
  title: 'Update dashboard',
  access: 'write',
  description:
    'Renames a dashboard, changes its description, default time range, visibility, or makes it the default.',
  input: z
    .object({
      organisation_id: organisationIdInput,
      dashboard_id: idInput('Dashboard'),
      name: nameInput.optional(),
      description: z.string().trim().max(2000).optional(),
      time_range: timeRangeInput.optional(),
      visibility: z.enum(['organisation', 'private']).optional(),
      is_default: z.boolean().optional(),
    })
    .strict(),
  async describe(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);
    const { organisation_id: _o, dashboard_id: _d, ...changes } = input;
    const summary = Object.entries(changes)
      .filter(([, v]) => v !== undefined)
      .map(([k, v]) => `${k.replace('_', ' ')} → ${String(v)}`)
      .join(', ');
    if (!summary) throw new ToolError('invalid_input', 'Nothing to change.');
    return `Update dashboard "${await nameOf('dashboard', ctx, organisationId, input.dashboard_id)}": ${summary}.`;
  },
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);
    const { organisation_id: _o, dashboard_id, ...changes } = input;
    if (Object.values(changes).every((v) => v === undefined))
      throw new ToolError('invalid_input', 'Nothing to change.');
    const dashboard = await ctx.api.updateDashboard(ctx.delegation, organisationId, dashboard_id, changes);
    return { updated: { id: dashboard.id, name: dashboard.name } };
  },
});

export const deleteDashboard = defineTool({
  name: 'delete_dashboard',
  title: 'Delete dashboard',
  access: 'write',
  description: 'Deletes a dashboard and its widgets. Telemetry is not affected.',
  input: z
    .object({
      organisation_id: organisationIdInput,
      dashboard_id: idInput('Dashboard'),
    })
    .strict(),
  async describe(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);
    return `Delete dashboard "${await nameOf('dashboard', ctx, organisationId, input.dashboard_id)}" and all its widgets.`;
  },
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);
    await ctx.api.deleteDashboard(ctx.delegation, organisationId, input.dashboard_id);
    return { deleted: input.dashboard_id };
  },
});

const widgetFields = {
  title: nameInput,
  type: z
    .enum(widgetTypes)
    .describe(
      'One value: kpi, stat, gauge, radial, thermometer, level, battery, linear, compass, donut, indicator. Over time: line, area, bar. On/off: state. Per-device latest values: table.',
    ),
  metric_key: metricKeyInput,
  aggregation: z.enum(['latest', 'raw', 'avg', 'min', 'max', 'sum', 'count']),
  time_range: timeRangeInput.optional().describe("Omit to follow the dashboard's range."),
  device_ids: z.array(z.uuid()).max(20).optional(),
  location_ids: z
    .array(z.uuid())
    .max(10)
    .optional()
    .describe("Includes sub-locations. Omit all sources to follow the dashboard's scope."),
  template_ids: z.array(z.uuid()).max(10).optional().describe('Every device of these templates.'),
};

function widgetBody(input: {
  title: string;
  type: string;
  metric_key: string;
  aggregation: string;
  time_range?: string;
  device_ids?: string[];
  location_ids?: string[];
  template_ids?: string[];
}) {
  return {
    title: input.title,
    type: input.type as WidgetType,
    metric_key: input.metric_key,
    aggregation: input.aggregation as 'latest',
    time_range: input.time_range ?? null,
    sources: [
      ...(input.device_ids ?? []).map((device_id) => ({ device_id })),
      ...(input.location_ids ?? []).map((location_id) => ({ location_id })),
      ...(input.template_ids ?? []).map((template_id) => ({ template_id })),
    ],
  };
}

export const addWidget = defineTool({
  name: 'add_dashboard_widget',
  title: 'Add dashboard widget',
  access: 'write',
  description:
    "Adds a chart or value to a dashboard. The calculation must suit the chart and the metric's data type (the server checks).",
  input: z
    .object({
      organisation_id: organisationIdInput,
      dashboard_id: idInput('Dashboard'),
      ...widgetFields,
    })
    .strict(),
  async describe(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);
    return `Add ${input.type} widget "${input.title}" (${input.aggregation} of ${input.metric_key}) to dashboard "${await nameOf('dashboard', ctx, organisationId, input.dashboard_id)}".`;
  },
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);
    const widget = await ctx.api.createWidget(
      ctx.delegation,
      organisationId,
      input.dashboard_id,
      widgetBody(input),
    );
    return { created: widget };
  },
});

export const replaceWidget = defineTool({
  name: 'update_dashboard_widget',
  title: 'Update dashboard widget',
  access: 'write',
  description:
    "Replaces a widget's settings (pass the full set of fields, as for add_dashboard_widget). Widget ids are in get_dashboard_summary.",
  input: z
    .object({
      organisation_id: organisationIdInput,
      dashboard_id: idInput('Dashboard'),
      widget_id: idInput('Widget'),
      ...widgetFields,
    })
    .strict(),
  async describe(input) {
    return `Change widget "${input.title}" to a ${input.type} showing ${input.aggregation} of ${input.metric_key}.`;
  },
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);
    const widget = await ctx.api.updateWidget(
      ctx.delegation,
      organisationId,
      input.dashboard_id,
      input.widget_id,
      widgetBody(input),
    );
    return { updated: widget };
  },
});

export const deleteWidget = defineTool({
  name: 'delete_dashboard_widget',
  title: 'Remove dashboard widget',
  access: 'write',
  description: 'Removes one widget from a dashboard.',
  input: z
    .object({
      organisation_id: organisationIdInput,
      dashboard_id: idInput('Dashboard'),
      widget_id: idInput('Widget'),
    })
    .strict(),
  async describe(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);
    const dashboard = await ctx.api.dashboard(ctx.delegation, organisationId, input.dashboard_id);
    const widget = dashboard.widgets.find((w) => w.id === input.widget_id);
    return `Remove widget "${widget?.title ?? input.widget_id.slice(0, 8)}" from dashboard "${dashboard.name}".`;
  },
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);
    await ctx.api.deleteWidget(ctx.delegation, organisationId, input.dashboard_id, input.widget_id);
    return { deleted: input.widget_id };
  },
});

export const tools = [
  listDashboards,
  getDashboardSummary,
  createDashboard,
  updateDashboard,
  deleteDashboard,
  addWidget,
  replaceWidget,
  deleteWidget,
];
