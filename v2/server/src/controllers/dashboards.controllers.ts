import { randomBytes } from 'node:crypto';

import type { Request, Response } from 'express';

import { resolveScope, runAnalyticsBatch } from '@/lib/analytics/analytics-engine';
import { can } from '@/lib/auth/permissions';
import { ApiError, body, parse, sendData, serialize, textParam, uuidParam } from '@/lib/core/http';
import { currentUserId } from '@/middleware/require-user';
import { discoverMetricsQuery } from '@/models/analytics.models';
import {
  deleteShareLinkQuery,
  findDashboardQuery,
  findShareLinkQuery,
  findSharedDashboardQuery,
  findWidgetQuery,
  insertDashboardQuery,
  insertWidgetQuery,
  listDashboardsQuery,
  listWidgetsQuery,
  removeDashboardQuery,
  removeWidgetQuery,
  replaceShareLinkQuery,
  updateDashboardQuery,
  updateLayoutQuery,
  updateWidgetQuery,
  type DashboardRow,
  type WidgetValues,
} from '@/models/dashboards.models';
import { findDeviceQuery } from '@/models/devices.models';
import { findLocationQuery } from '@/models/locations.models';
import { findCalendarQuery } from '@/models/settings.models';
import { findTemplateQuery } from '@/models/templates.models';
import {
  analyticsBatchResultSchema,
  analyticsQuerySchema,
  buildWidgetQuery,
} from '@vizibble/shared/analytics';
import {
  createDashboardSchema,
  createShareLinkSchema,
  dashboardDetailSchema,
  dashboardListQuerySchema,
  dashboardSchema,
  isCompatible,
  publicDashboardQuerySchema,
  shareLinkSchema,
  updateDashboardSchema,
  widgetInputSchema,
  widgetLayoutSchema,
  type DashboardDetail,
  type MetricDataType,
  type WidgetInput,
} from '@vizibble/shared/dashboards';

function organisationParam(req: Request) {
  return textParam(req.params.organisationId, 'organisation id');
}

/** Whether the signed-in member may edit dashboards; private ones only reach their creator. */
function canEditDashboards(req: Request) {
  return can(req, { dashboard: ['update'] });
}

function presentDashboard(row: DashboardRow, canEdit: boolean) {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    scope: row.scope,
    locationId: row.locationId,
    deviceId: row.deviceId,
    templateId: row.templateId,
    createdBy: row.createdBy,
    visibility: row.visibility,
    isDefault: row.isDefault,
    timeRange: row.timeRange,
    timeFrom: row.timeFrom,
    timeTo: row.timeTo,
    canEdit,
    updatedAt: row.updatedAt,
  };
}

const toNumber = (value: string | null) => (value === null ? null : Number(value));

/** A dashboard with its widgets, in the API shape. */
async function presentDetail(row: DashboardRow, canEdit: boolean) {
  const widgets = await listWidgetsQuery(row.id, row.organizationId);

  return {
    ...presentDashboard(row, canEdit),
    widgets: widgets.map((widget) => ({
      id: widget.id,
      dashboardId: widget.dashboardId,
      title: widget.title,
      type: widget.type,
      metricKey: widget.metricKey,
      aggregation: widget.aggregation,
      bucketSize: widget.bucketSize,
      splitByDevice: widget.splitByDevice,
      comparePrevious: widget.comparePrevious,
      timeRange: widget.timeRange,
      timeFrom: widget.timeFrom,
      timeTo: widget.timeTo,
      latitudeMetric: widget.latitudeMetric,
      longitudeMetric: widget.longitudeMetric,
      sources: widget.sources.map((source) => ({
        deviceId: source.deviceId,
        locationId: source.locationId,
        templateId: source.templateId,
        includeChildLocations: source.includeChildLocations,
      })),
      decimals: widget.decimals,
      showUnit: widget.showUnit,
      showLegend: widget.showLegend,
      color: widget.color,
      minValue: toNumber(widget.minValue),
      maxValue: toNumber(widget.maxValue),
      trueLabel: widget.trueLabel,
      falseLabel: widget.falseLabel,
      thresholds: widget.thresholds.map((threshold) => ({
        value: Number(threshold.value),
        color: threshold.color,
        label: threshold.label,
      })),
      x: widget.x,
      y: widget.y,
      width: widget.width,
      height: widget.height,
    })),
  };
}

async function dashboardOrThrow(req: Request) {
  const organisationId = organisationParam(req);

  const id = uuidParam(req.params.dashboardId, 'dashboard id');

  const row = await findDashboardQuery(id, organisationId, currentUserId(req));

  if (!row) {
    throw new ApiError(404, 'Dashboard not found');
  }

  return row;
}

/** The route guard has already checked dashboard:update. */
const editableDashboardOrThrow = dashboardOrThrow;

// Dashboards
export async function listDashboardsController(req: Request, res: Response) {
  const organisationId = organisationParam(req);

  const filters = parse(dashboardListQuerySchema, req.query);

  const rows = await listDashboardsQuery(organisationId, currentUserId(req), {
    scope: filters.scope,
    locationId: filters.location_id,
    deviceId: filters.device_id,
    templateId: filters.template_id,
  });

  return sendData(
    res,
    rows.map((row) => presentDashboard(row, canEditDashboards(req))),
    200,
    dashboardSchema.array(),
  );
}

export async function createDashboardController(req: Request, res: Response) {
  const organisationId = organisationParam(req);

  const values = parse(createDashboardSchema, body(req));

  if (values.location_id && !(await findLocationQuery(values.location_id, organisationId))) {
    throw new ApiError(400, 'Location must belong to this organisation');
  }
  if (values.device_id && !(await findDeviceQuery(values.device_id, organisationId))) {
    throw new ApiError(400, 'Device must belong to this organisation');
  }
  if (values.template_id && !(await findTemplateQuery(values.template_id, organisationId))) {
    throw new ApiError(400, 'Template must belong to this organisation');
  }
  const row = await insertDashboardQuery({
    id: crypto.randomUUID(),
    organizationId: organisationId,
    name: values.name,
    description: values.description ?? null,
    scope: values.scope,
    locationId: values.location_id ?? null,
    deviceId: values.device_id ?? null,
    templateId: values.template_id ?? null,
    createdBy: currentUserId(req),
    visibility: values.visibility ?? 'organisation',
    isDefault: values.is_default ?? false,
    timeRange: values.time_range ?? '24h',
    timeFrom: values.time_from ? new Date(values.time_from) : null,
    timeTo: values.time_to ? new Date(values.time_to) : null,
  });

  return sendData(res, await presentDetail(row, canEditDashboards(req)), 201, dashboardDetailSchema);
}

export async function getDashboardController(req: Request, res: Response) {
  const row = await dashboardOrThrow(req);

  return sendData(res, await presentDetail(row, canEditDashboards(req)), 200, dashboardDetailSchema);
}

export async function updateDashboardController(req: Request, res: Response) {
  const current = await editableDashboardOrThrow(req);

  const values = parse(updateDashboardSchema, body(req));

  const timeRange = values.time_range ?? current.timeRange;

  const custom = timeRange === 'custom';

  const patch: Parameters<typeof updateDashboardQuery>[1] = {};

  if (values.name !== undefined) {
    patch.name = values.name;
  }
  if (values.description !== undefined) {
    patch.description = values.description;
  }
  if (values.visibility !== undefined) {
    patch.visibility = values.visibility;
  }
  if (values.is_default !== undefined) {
    patch.isDefault = values.is_default;
  }
  if (values.time_range !== undefined) {
    patch.timeRange = timeRange;
    patch.timeFrom = custom && values.time_from ? new Date(values.time_from) : null;
    patch.timeTo = custom && values.time_to ? new Date(values.time_to) : null;
  }

  const updated = await updateDashboardQuery(current, patch);

  if (!updated) {
    throw new ApiError(404, 'Dashboard not found');
  }

  return sendData(res, await presentDetail(updated, canEditDashboards(req)), 200, dashboardDetailSchema);
}

export async function deleteDashboardController(req: Request, res: Response) {
  const row = await editableDashboardOrThrow(req);

  const deleted = await removeDashboardQuery(row.id, row.organizationId);

  if (!deleted) {
    throw new ApiError(404, 'Dashboard not found');
  }

  return res.status(204).send();
}

// Widgets
/**
 * Checks sources belong to the organisation and the parameter exists on at least one
 * device in the widget's scope with a type the visualisation can draw.
 *
 * For multi-metric widgets each alias is validated independently; a formula widget
 * skips the aggregation-compatibility check since derived values aren't constrained
 * by the underlying type the same way a single metric is.
 */
async function validateWidget(dashboard: DashboardRow, values: WidgetInput) {
  const sources = values.sources ?? [];

  const scope =
    sources.length > 0
      ? {
          device_ids: sources.flatMap((s) => (s.device_id ? [s.device_id] : [])),
          location_ids: sources.flatMap((s) => (s.location_id ? [s.location_id] : [])),
          template_ids: sources.flatMap((s) => (s.template_id ? [s.template_id] : [])),
          include_child_locations: sources.every((s) => s.include_child_locations !== false),
        }
      : {
          device_ids: dashboard.deviceId ? [dashboard.deviceId] : [],
          location_ids: dashboard.locationId ? [dashboard.locationId] : [],
          template_ids: dashboard.templateId ? [dashboard.templateId] : [],
          include_child_locations: true,
        };

  const { devices } = await resolveScope(dashboard.organizationId, scope);

  const discoveredMetrics = await discoverMetricsQuery(devices.map((d) => d.id));

  // Collect all metric keys that need validating — the primary key plus any aliases.
  const keysToCheck: { key: string; aggregation: string }[] = [];

  if (values.metric_key && values.aggregation) {
    keysToCheck.push({ key: values.metric_key, aggregation: values.aggregation });
  }
  for (const m of values.metrics ?? []) {
    keysToCheck.push({ key: m.metric_key, aggregation: m.aggregation });
  }

  for (const { key, aggregation } of keysToCheck) {
    const metric = discoveredMetrics.find((row) => row.key === key);

    if (!metric) {
      throw new ApiError(400, "No device in this widget's scope records the chosen parameter");
    }
    // Skip the compatibility check for formula widgets — the formula result
    // may differ in data type from its inputs, and the user chose the type.
    if (
      !values.formula &&
      !isCompatible(
        values.type,
        metric.data_type as MetricDataType,
        aggregation as Parameters<typeof isCompatible>[2],
      )
    ) {
      throw new ApiError(
        400,
        `"${metric.label}" can't be shown this way. Choose another visualisation or calculation.`,
      );
    }
  }

  if (values.type === 'map') {
    for (const key of [values.latitude_metric, values.longitude_metric]) {
      const position = discoveredMetrics.find((row) => row.key === key);

      if (!position || position.data_type === 'string' || position.data_type === 'boolean') {
        throw new ApiError(400, 'Latitude and longitude must be numeric parameters');
      }
    }
  }
}

function widgetColumns(values: WidgetInput): WidgetValues {
  const custom = values.time_range === 'custom';

  return {
    title: values.title,
    type: values.type,
    metricKey: values.metric_key ?? null,
    aggregation: values.aggregation ?? null,
    bucketSize: values.bucket_size ?? 'auto',
    splitByDevice: values.split_by_device ?? true,
    comparePrevious: values.compare_previous ?? true,
    timeRange: values.time_range ?? null,
    timeFrom: custom && values.time_from ? new Date(values.time_from) : null,
    timeTo: custom && values.time_to ? new Date(values.time_to) : null,
    latitudeMetric: values.type === 'map' ? (values.latitude_metric ?? null) : null,
    longitudeMetric: values.type === 'map' ? (values.longitude_metric ?? null) : null,
    formula: values.formula ?? null,
    unitOverride: values.unit_override ?? null,
    decimals: values.decimals ?? null,
    showUnit: values.show_unit ?? true,
    showLegend: values.show_legend ?? true,
    color: values.color ?? null,
    minValue: values.min_value == null ? null : String(values.min_value),
    maxValue: values.max_value == null ? null : String(values.max_value),
    trueLabel: values.true_label || null,
    falseLabel: values.false_label || null,
    width: values.width ?? 4,
    height: values.height ?? 2,
  };
}

function childRows(values: WidgetInput) {
  return {
    sources: (values.sources ?? []).map((source) => ({
      deviceId: source.device_id ?? null,
      locationId: source.location_id ?? null,
      templateId: source.template_id ?? null,
      includeChildLocations: source.include_child_locations ?? true,
    })),
    thresholds: (values.thresholds ?? []).map((threshold) => ({
      value: String(threshold.value),
      color: threshold.color,
      label: threshold.label || null,
    })),
  };
}

export async function createWidgetController(req: Request, res: Response) {
  const dashboard = await editableDashboardOrThrow(req);

  const values = parse(widgetInputSchema, body(req));

  await validateWidget(dashboard, values);
  const { sources, thresholds } = childRows(values);

  await insertWidgetQuery(dashboard.organizationId, dashboard.id, widgetColumns(values), sources, thresholds);

  return sendData(res, await presentDetail(dashboard, canEditDashboards(req)), 201, dashboardDetailSchema);
}

/** Full replacement: the editor always sends the whole widget. */
export async function updateWidgetController(req: Request, res: Response) {
  const dashboard = await editableDashboardOrThrow(req);

  const widgetId = uuidParam(req.params.widgetId, 'widget id');

  if (!(await findWidgetQuery(widgetId, dashboard.id, dashboard.organizationId))) {
    throw new ApiError(404, 'Widget not found');
  }
  const values = parse(widgetInputSchema, body(req));

  await validateWidget(dashboard, values);
  const { sources, thresholds } = childRows(values);

  await updateWidgetQuery(
    dashboard.organizationId,
    dashboard.id,
    widgetId,
    widgetColumns(values),
    sources,
    thresholds,
  );

  return sendData(res, await presentDetail(dashboard, canEditDashboards(req)), 200, dashboardDetailSchema);
}

export async function deleteWidgetController(req: Request, res: Response) {
  const dashboard = await editableDashboardOrThrow(req);

  const widgetId = uuidParam(req.params.widgetId, 'widget id');

  const deleted = await removeWidgetQuery(dashboard.organizationId, dashboard.id, widgetId);

  if (!deleted) {
    throw new ApiError(404, 'Widget not found');
  }

  return res.status(204).send();
}

export async function updateLayoutController(req: Request, res: Response) {
  const dashboard = await editableDashboardOrThrow(req);

  const { widgets } = parse(widgetLayoutSchema, body(req));

  await updateLayoutQuery(
    dashboard.organizationId,
    dashboard.id,
    widgets.map((widget) => ({
      id: widget.id,
      x: widget.x,
      y: widget.y,
      width: widget.width,
      height: widget.height,
    })),
  );

  return sendData(res, await presentDetail(dashboard, canEditDashboards(req)), 200, dashboardDetailSchema);
}

/** 192 bits of randomness: unguessable, and short enough for a URL. */
function newToken() {
  return randomBytes(24).toString('base64url');
}

// Managing a dashboard's link (signed in; route guard checks dashboard:update)

export async function getShareLinkController(req: Request, res: Response) {
  const dashboard = await dashboardOrThrow(req);

  const link = await findShareLinkQuery(dashboard.id, dashboard.organizationId);

  return sendData(res, link ?? null, 200, shareLinkSchema.nullable());
}

export async function replaceShareLinkController(req: Request, res: Response) {
  const dashboard = await dashboardOrThrow(req);

  const values = parse(createShareLinkSchema, body(req));

  const link = await replaceShareLinkQuery({
    dashboardId: dashboard.id,
    organisationId: dashboard.organizationId,
    token: newToken(),
    createdBy: currentUserId(req),
    expiresAt: values.expires_at ? new Date(values.expires_at) : null,
  });

  return sendData(res, link, 200, shareLinkSchema);
}

export async function deleteShareLinkController(req: Request, res: Response) {
  const dashboard = await dashboardOrThrow(req);

  await deleteShareLinkQuery(dashboard.id, dashboard.organizationId);

  return res.status(204).send();
}

// Public, read-only access through a token (no sign-in)

/** One message for unknown, revoked and expired links, so tokens can't be probed. */
async function sharedDashboardOrThrow(req: Request) {
  const token = textParam(req.params.token, 'share token');

  const row = await findSharedDashboardQuery(token);

  if (!row) {
    throw new ApiError(404, 'This link is invalid or has expired');
  }
  const detail = dashboardDetailSchema.parse(serialize(await presentDetail(row, false)));

  // Viewers outside the organisation don't need to know who built it.
  return { row, detail: { ...detail, created_by: null } };
}

export async function getPublicDashboardController(req: Request, res: Response) {
  const { detail } = await sharedDashboardOrThrow(req);

  return sendData(res, detail, 200, dashboardDetailSchema);
}

/** Queries come from the saved widgets, never from the request; only the period can change. */
function widgetQueries(
  detail: DashboardDetail,
  period: {
    time_range: DashboardDetail['time_range'];
    time_from?: string | null;
    time_to?: string | null;
  },
) {
  const filters = {
    timeRange: period.time_range,
    timeFrom: period.time_from ?? null,
    timeTo: period.time_to ?? null,
  };

  return detail.widgets.map((widget) =>
    analyticsQuerySchema.parse(
      buildWidgetQuery(
        widget.id,
        {
          ...widget,
          // The API serialises these as Date; the query builder expects ISO strings.
          time_from: widget.time_from?.toISOString() ?? null,
          time_to: widget.time_to?.toISOString() ?? null,
          // `metric_key` and `aggregation` are nullable in multi-metric widgets; fall
          // back to the first alias so the query is always structurally valid.
          metric_key: widget.metric_key ?? widget.metrics?.[0]?.metric_key,
          aggregation: widget.aggregation ?? widget.metrics?.[0]?.aggregation,
        },
        detail,
        filters,
      ),
    ),
  );
}

export async function queryPublicDashboardController(req: Request, res: Response) {
  const { row, detail } = await sharedDashboardOrThrow(req);

  const period = parse(publicDashboardQuerySchema, body(req));

  const calendar = await findCalendarQuery(row.organizationId);

  const results = await runAnalyticsBatch(calendar, widgetQueries(detail, period));

  return sendData(res, { timezone: calendar.timezone, results }, 200, analyticsBatchResultSchema);
}
