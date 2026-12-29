import { z } from 'zod';

import { defineTool, ToolError, type ToolContext } from '@/mcp/server/define-tool';
import {
  coverageText,
  idInput,
  nameInput,
  nameOf,
  organisationIdInput,
  resolveOrganisation,
  timeRangeInput,
} from '@/mcp/server/results';
import { dashboardScopes } from '@/mcp/upstream/schemas';
import {
  addWidgets,
  dashboardScope,
  MAX_WIDGETS,
  mergeWidget,
  prepareWidgets,
  untouched,
  widgetFields,
  widgetItem,
  widgetText,
  type WidgetItem,
} from './widgets';

export const listDashboards = defineTool({
  name: 'list_dashboards',
  title: 'List dashboards',
  description:
    "Lists the dashboards the user can see in the organisation (shared ones and their own private ones). Pass `dashboard_id` to get one dashboard's widgets instead: each widget's id, title, type, metric, calculation and period. Widget ids are needed to edit or delete a widget. Use the readings tools for the actual values.",
  input: z
    .object({ organisation_id: organisationIdInput, dashboard_id: idInput('Dashboard').optional() })
    .strict(),
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    if (input.dashboard_id) {
      const dashboard = await ctx.api.dashboard(ctx.delegation, organisationId, input.dashboard_id);

      return {
        id: dashboard.id,
        name: dashboard.name,
        scope: dashboard.scope,
        widgets: dashboard.widgets.map((w) => ({
          id: w.id,
          title: w.title,
          type: w.type,
          metric_key: w.metric_key,
          aggregation: w.aggregation,
          time_range: w.time_range,
        })),
      };
    }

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

export const createDashboard = defineTool({
  name: 'create_dashboard',
  title: 'Create dashboard',
  access: 'write',
  description:
    "Creates a dashboard for the whole organisation, one location, one device, or every device of one template. Shared with the organisation unless visibility is 'private'. Pass its charts in `widgets`, in reading order, to make it whole in one go. All are checked first: if one cannot work, nothing is created and the reason is given.",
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
      widgets: z.array(widgetItem).max(MAX_WIDGETS).default([]),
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
  async describe(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    const scope = dashboardScope(input);

    const widgets = await prepareWidgets(ctx, organisationId, scope, input.widgets);

    const charts = widgets.length > 0 ? ` with ${widgets.map(widgetText).join('; ')}` : ', empty';

    return `Create ${input.visibility === 'private' ? 'private' : 'shared'} dashboard "${input.name}" for ${await coverageText(ctx, organisationId, scope)} (${input.time_range.replaceAll('_', ' ')})${charts}.`;
  },
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    const widgets = await prepareWidgets(ctx, organisationId, dashboardScope(input), input.widgets);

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

    return {
      created: {
        id: dashboard.id,
        name: dashboard.name,
        ...(await addWidgets(ctx, organisationId, dashboard.id, widgets, [])),
      },
    };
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

    if (!summary) {
      throw new ToolError('invalid_input', 'Nothing to change.');
    }

    return `Update dashboard "${await nameOf('dashboard', ctx, organisationId, input.dashboard_id)}": ${summary}.`;
  },
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    const { organisation_id: _o, dashboard_id, ...changes } = input;

    if (Object.values(changes).every((v) => v === undefined)) {
      throw new ToolError('invalid_input', 'Nothing to change.');
    }
    const dashboard = await ctx.api.updateDashboard(ctx.delegation, organisationId, dashboard_id, changes);

    return { updated: { id: dashboard.id, name: dashboard.name } };
  },
});

export const addWidget = defineTool({
  name: 'add_dashboard_widget',
  title: 'Add dashboard widgets',
  access: 'write',
  description:
    'Adds one or more charts or values to a dashboard, below what is there. All are checked first: if one cannot work, nothing is added and the reason is given.',
  input: z
    .object({
      organisation_id: organisationIdInput,
      dashboard_id: idInput('Dashboard'),
      widgets: z.array(widgetItem).min(1).max(MAX_WIDGETS),
    })
    .strict(),
  async describe(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    const dashboard = await ctx.api.dashboard(ctx.delegation, organisationId, input.dashboard_id);

    const widgets = await prepareWidgets(ctx, organisationId, dashboardScope(dashboard), input.widgets);

    return `Add to dashboard "${dashboard.name}": ${widgets.map(widgetText).join('; ')}.`;
  },
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    const dashboard = await ctx.api.dashboard(ctx.delegation, organisationId, input.dashboard_id);

    const widgets = await prepareWidgets(ctx, organisationId, dashboardScope(dashboard), input.widgets);

    const added = await addWidgets(ctx, organisationId, input.dashboard_id, widgets, dashboard.widgets);

    if (added.widgets.length === 0) {
      throw new ToolError('unavailable', `Nothing was added. ${added.not_added?.[0]?.why ?? ''}`);
    }

    return { created: added };
  },
});

/** The saved widget with the asked changes, checked and complete. */
async function changedWidget(
  ctx: ToolContext,
  organisationId: string,
  dashboardId: string,
  widgetId: string,
  changes: WidgetItem,
) {
  if (Object.values(changes).every((value) => value === undefined)) {
    throw new ToolError('invalid_input', 'Nothing to change.');
  }
  const dashboard = await ctx.api.dashboard(ctx.delegation, organisationId, dashboardId);

  const current = dashboard.widgets.find((widget) => widget.id === widgetId);

  if (!current) {
    throw new ToolError('not_found', "That widget isn't on this dashboard.");
  }
  const [widget] = await prepareWidgets(ctx, organisationId, dashboardScope(dashboard), [
    mergeWidget(current, changes),
  ]);

  if (!widget) {
    throw new ToolError('internal', 'The widget could not be prepared.');
  }

  return { dashboard, current, widget: { ...widget, ...untouched(current, changes) } };
}

export const updateWidget = defineTool({
  name: 'update_dashboard_widget',
  title: 'Update dashboard widget',
  access: 'write',
  description:
    'Changes one chart. Send only what changes; everything else about it stays. Sending any of device_ids, location_ids or template_ids replaces what it covers; thresholds replaces all its colours. Widget ids are in list_dashboards with a dashboard_id.',
  input: z
    .object({
      organisation_id: organisationIdInput,
      dashboard_id: idInput('Dashboard'),
      widget_id: idInput('Widget'),
      ...widgetFields,
    })
    .strict(),
  async describe(input, ctx) {
    const { organisation_id, dashboard_id, widget_id, ...changes } = input;

    const organisationId = await resolveOrganisation(ctx, organisation_id);

    const { dashboard, current, widget } = await changedWidget(
      ctx,
      organisationId,
      dashboard_id,
      widget_id,
      changes,
    );

    const covers =
      changes.device_ids || changes.location_ids || changes.template_ids
        ? `, covering ${await coverageText(ctx, organisationId, changes)}`
        : '';

    const settings = [
      changes.time_range && `period ${changes.time_range.replaceAll('_', ' ')}`,
      changes.bucket_size && `one point per ${changes.bucket_size}`,
      changes.split_by_device !== undefined &&
        (changes.split_by_device ? 'one value per device' : 'all devices combined'),
      changes.thresholds && `colours from ${changes.thresholds.map((t) => t.value).join(', ') || 'none'}`,
      (changes.min_value !== undefined || changes.max_value !== undefined) &&
        `scale ${widget.min_value ?? 'auto'} to ${widget.max_value ?? 'auto'}`,
      changes.decimals !== undefined && `${changes.decimals} decimals`,
      (changes.width || changes.height) && `size ${widget.width} × ${widget.height}`,
    ].filter(Boolean);

    return `On dashboard "${dashboard.name}", change "${current.title}" to ${widgetText(widget)}${covers}${settings.length > 0 ? `; ${settings.join(', ')}` : ''}. Its other settings stay.`;
  },
  async run(input, ctx) {
    const { organisation_id, dashboard_id, widget_id, ...changes } = input;

    const organisationId = await resolveOrganisation(ctx, organisation_id);

    const { widget } = await changedWidget(ctx, organisationId, dashboard_id, widget_id, changes);

    await ctx.api.updateWidget(ctx.delegation, organisationId, dashboard_id, widget_id, widget);

    return { updated: { id: widget_id, title: widget.title, shows: widgetText(widget) } };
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

export const deleteDashboard = defineTool({
  name: 'delete_dashboard',
  title: 'Delete dashboard',
  access: 'write',
  description:
    'Deletes a dashboard with all its widgets and its share link. Refused while a report emails it.',
  input: z.object({ organisation_id: organisationIdInput, dashboard_id: idInput('Dashboard') }).strict(),
  async describe(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    return `Delete dashboard "${await nameOf('dashboard', ctx, organisationId, input.dashboard_id)}". Its widgets and share link go too, and this cannot be undone.`;
  },
  async run(input, ctx) {
    const organisationId = await resolveOrganisation(ctx, input.organisation_id);

    await ctx.api.deleteDashboard(ctx.delegation, organisationId, input.dashboard_id);

    return { deleted: input.dashboard_id };
  },
});

export const tools = [
  listDashboards,
  createDashboard,
  updateDashboard,
  deleteDashboard,
  addWidget,
  updateWidget,
  deleteWidget,
];
