import axios, { type AxiosInstance } from 'axios';
import CircuitBreaker from 'opossum';
import { z } from 'zod';

import { buildPath, routes } from '@vizibble/shared/routes';

import { env, urls } from '@/core/config';
import { logContext, logger } from '@/core/logger';
import { recordDuration } from '@/core/stats';
import {
  alertDetailSchema,
  alertEventSchema,
  alertSummarySchema,
  analyticsBatchResultSchema,
  dashboardDetailSchema,
  dashboardSchema,
  deviceSchema,
  discoveredMetricSchema,
  locationSchema,
  meSchema,
  metricDefinitionSchema,
  organisationAccessSchema,
  readingsPageSchema,
  reportDetailSchema,
  reportRunSchema,
  reportSummarySchema,
  scopedDeviceListSchema,
  settingsSchema,
  templateSchema,
  templateSummarySchema,
  widgetSchema,
  type AnalyticsQuery,
  type TemplateParameterInput,
  type WidgetInput,
} from '@/upstream/schemas';

/**
 * Who a call is made for. The MCP access token is never forwarded (its audience is Vera);
 * the main server verifies a delegation it issued itself and can revoke.
 */
export type Delegation =
  { kind: 'mcp'; userId: string; clientId: string } | { kind: 'grant'; grantToken: string };

export type ApiErrorCode =
  'delegation_revoked' | 'forbidden' | 'not_found' | 'invalid_request' | 'unavailable';

export class VizibbleApiError extends Error {
  constructor(
    readonly code: ApiErrorCode,
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = 'VizibbleApiError';
  }
}

const UNAVAILABLE = 'Vizibble is temporarily unavailable. Please try again shortly.';
const RETRIES = 2;

function codeFor(status: number): ApiErrorCode {
  if (status === 401) return 'delegation_revoked';
  if (status === 403) return 'forbidden';
  if (status === 404) return 'not_found';
  if (status >= 400 && status < 500) return 'invalid_request';
  return 'unavailable';
}

type Request = {
  operation: string;
  method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  path: string;
  delegation?: Delegation;
  query?: Record<string, string | number | boolean | undefined>;
  body?: unknown;
  /** Only read requests are retried. */
  retry?: boolean;
};

let http: AxiosInstance | undefined;
function client() {
  http ??= axios.create({
    baseURL: urls().apiBase,
    timeout: 8000,
    headers: {
      authorization: `Bearer ${env().VIZIBBLE_SERVICE_TOKEN}`,
      accept: 'application/json',
    },
    // Every status is handled below, so axios never throws for HTTP errors.
    validateStatus: () => true,
  });
  return http;
}

function delegationHeaders(delegation?: Delegation): Record<string, string> {
  const { requestId, correlationId, tool } = logContext();
  const headers: Record<string, string> = {};
  if (requestId) headers['x-request-id'] = requestId;
  if (correlationId) headers['x-correlation-id'] = correlationId;
  if (tool) headers['x-vizibble-tool'] = tool;
  if (delegation?.kind === 'mcp') {
    headers['x-vizibble-delegation'] = 'mcp';
    headers['x-vizibble-user'] = delegation.userId;
    headers['x-vizibble-client'] = delegation.clientId;
  } else if (delegation?.kind === 'grant') {
    headers['x-vizibble-delegation'] = 'grant';
    headers['x-vizibble-grant'] = delegation.grantToken;
  }
  return headers;
}

/** One HTTP exchange with bounded retries on network errors and 502-504. */
async function send(request: Request): Promise<unknown> {
  const attempts = request.retry === false ? 1 : RETRIES + 1;
  for (let attempt = 1; ; attempt++) {
    const started = performance.now();
    try {
      const response = await client().request<{
        data?: unknown;
        error?: string;
      } | null>({
        method: request.method,
        url: request.path,
        params: request.query,
        data: request.body,
        headers: delegationHeaders(request.delegation),
      });
      if (response.status >= 502 && response.status <= 504 && attempt < attempts) {
        await Bun.sleep(200 * 2 ** attempt);
        continue;
      }
      if (response.status >= 400) {
        const code = codeFor(response.status);
        const message = code === 'unavailable' ? UNAVAILABLE : (response.data?.error ?? 'Request failed');
        throw new VizibbleApiError(code, message, response.status);
      }
      return response.data?.data ?? null;
    } catch (error) {
      if (error instanceof VizibbleApiError) throw error;
      if (attempt < attempts) {
        await Bun.sleep(200 * 2 ** attempt);
        continue;
      }
      logger.warn('Main API unreachable', {
        operation: request.operation,
        error: (error as Error).message,
      });
      throw new VizibbleApiError('unavailable', UNAVAILABLE);
    } finally {
      recordDuration(`main_api.${request.operation}`, performance.now() - started);
    }
  }
}

// Opens after repeated upstream failures so calls fail fast instead of piling on.
// A user's 4xx (revoked, forbidden, not found) never counts as a failure.
const breaker = new CircuitBreaker(send, {
  timeout: false,
  errorThresholdPercentage: 50,
  volumeThreshold: 5,
  resetTimeout: 15_000,
  errorFilter: (error: unknown) => error instanceof VizibbleApiError && error.code !== 'unavailable',
});
breaker.on('open', () => logger.warn('Main API circuit opened'));
breaker.on('close', () => logger.info('Main API circuit closed'));

export function circuitState() {
  if (breaker.opened) return 'open';
  return breaker.halfOpen ? 'half-open' : 'closed';
}

async function call<T extends z.ZodType>(request: Request, schema: T): Promise<z.infer<T>> {
  let data: unknown;
  try {
    data = await breaker.fire(request);
  } catch (error) {
    if (error instanceof VizibbleApiError) throw error;
    throw new VizibbleApiError('unavailable', UNAVAILABLE); // circuit open
  }
  const parsed = schema.safeParse(data);
  if (!parsed.success) {
    logger.error('Main API response violates contract', {
      operation: request.operation,
      issues: parsed.error.issues.slice(0, 3),
    });
    throw new VizibbleApiError('unavailable', UNAVAILABLE);
  }
  return parsed.data;
}

/**
 * The only way Vera reaches business data. Each function is one documented main-API
 * operation; there is no generic request a model could misuse.
 */
export const vizibble = {
  me: (d: Delegation) =>
    call(
      {
        operation: 'me',
        method: 'GET',
        path: routes.integrationApi.me,
        delegation: d,
      },
      meSchema,
    ),

  organisation: (d: Delegation, organisationId: string) =>
    call(
      {
        operation: 'organisation',
        method: 'GET',
        path: buildPath(routes.integrationApi.organisation, { organisationId }),
        delegation: d,
      },
      organisationAccessSchema,
    ),

  locations: (d: Delegation, organisationId: string) =>
    call(
      {
        operation: 'locations',
        method: 'GET',
        path: buildPath(routes.integrationApi.locations, { organisationId }),
        delegation: d,
      },
      z.array(locationSchema),
    ),

  location: (d: Delegation, organisationId: string, locationId: string) =>
    call(
      {
        operation: 'location',
        method: 'GET',
        path: buildPath(routes.integrationApi.location, {
          organisationId,
          locationId,
        }),
        delegation: d,
      },
      locationSchema,
    ),

  devices: (
    d: Delegation,
    organisationId: string,
    filter: { locationId?: string; includeDescendants?: boolean } = {},
  ) =>
    call(
      {
        operation: 'devices',
        method: 'GET',
        path: buildPath(routes.integrationApi.devices, { organisationId }),
        delegation: d,
        query: {
          location_id: filter.locationId,
          include_descendants: filter.includeDescendants ?? true,
        },
      },
      scopedDeviceListSchema,
    ),

  device: (d: Delegation, organisationId: string, deviceId: string) =>
    call(
      {
        operation: 'device',
        method: 'GET',
        path: buildPath(routes.integrationApi.device, {
          organisationId,
          deviceId,
        }),
        delegation: d,
      },
      deviceSchema,
    ),

  metrics: (
    d: Delegation,
    organisationId: string,
    scope: { device_ids?: string[]; location_ids?: string[] },
  ) =>
    call(
      {
        operation: 'metrics',
        method: 'POST',
        path: buildPath(routes.integrationApi.metrics, { organisationId }),
        delegation: d,
        body: { scope },
      },
      z.array(discoveredMetricSchema),
    ),

  analytics: (d: Delegation, organisationId: string, queries: AnalyticsQuery[]) =>
    call(
      {
        operation: 'analytics',
        method: 'POST',
        path: buildPath(routes.integrationApi.analytics, { organisationId }),
        delegation: d,
        body: { queries },
      },
      analyticsBatchResultSchema,
    ),

  readings: (
    d: Delegation,
    organisationId: string,
    q: {
      deviceId: string;
      metricKey?: string;
      timeRange: string;
      from?: string;
      to?: string;
      limit: number;
      cursor?: string;
    },
  ) =>
    call(
      {
        operation: 'readings',
        method: 'GET',
        path: buildPath(routes.integrationApi.readings, { organisationId }),
        delegation: d,
        query: {
          device_id: q.deviceId,
          metric_key: q.metricKey,
          time_range: q.timeRange,
          from: q.from,
          to: q.to,
          limit: q.limit,
          cursor: q.cursor,
        },
      },
      readingsPageSchema,
    ),

  dashboards: (d: Delegation, organisationId: string) =>
    call(
      {
        operation: 'dashboards',
        method: 'GET',
        path: buildPath(routes.integrationApi.dashboards, { organisationId }),
        delegation: d,
      },
      z.array(dashboardSchema),
    ),

  dashboard: (d: Delegation, organisationId: string, dashboardId: string) =>
    call(
      {
        operation: 'dashboard',
        method: 'GET',
        path: buildPath(routes.integrationApi.dashboard, {
          organisationId,
          dashboardId,
        }),
        delegation: d,
      },
      dashboardDetailSchema,
    ),

  templates: (d: Delegation, organisationId: string) =>
    call(
      {
        operation: 'templates',
        method: 'GET',
        path: buildPath(routes.integrationApi.templates, { organisationId }),
        delegation: d,
      },
      z.array(templateSummarySchema),
    ),

  template: (d: Delegation, organisationId: string, templateId: string) =>
    call(
      {
        operation: 'template',
        method: 'GET',
        path: buildPath(routes.integrationApi.template, {
          organisationId,
          templateId,
        }),
        delegation: d,
      },
      templateSchema,
    ),

  metricDefinitions: (d: Delegation, organisationId: string) =>
    call(
      {
        operation: 'metric_definitions',
        method: 'GET',
        path: buildPath(routes.integrationApi.metricDefinitions, {
          organisationId,
        }),
        delegation: d,
      },
      z.array(metricDefinitionSchema),
    ),

  createMetricDefinition: (
    d: Delegation,
    organisationId: string,
    body: {
      key: string;
      label: string;
      data_type: string;
      unit?: string | null;
      symbol?: string | null;
    },
  ) =>
    call(
      {
        operation: 'create_metric_definition',
        method: 'POST',
        path: buildPath(routes.integrationApi.metricDefinitions, {
          organisationId,
        }),
        delegation: d,
        body,
        retry: false,
      },
      metricDefinitionSchema,
    ),

  settings: (d: Delegation, organisationId: string) =>
    call(
      {
        operation: 'settings',
        method: 'GET',
        path: buildPath(routes.integrationApi.settings, { organisationId }),
        delegation: d,
      },
      settingsSchema,
    ),

  createLocation: (
    d: Delegation,
    organisationId: string,
    body: {
      name: string;
      parent_id?: string | null;
      can_have_children: boolean;
    },
  ) =>
    call(
      {
        operation: 'create_location',
        method: 'POST',
        path: buildPath(routes.integrationApi.locations, { organisationId }),
        delegation: d,
        body,
        retry: false,
      },
      locationSchema,
    ),

  renameLocation: (d: Delegation, organisationId: string, locationId: string, name: string) =>
    call(
      {
        operation: 'rename_location',
        method: 'PATCH',
        path: buildPath(routes.integrationApi.location, {
          organisationId,
          locationId,
        }),
        delegation: d,
        body: { name },
        retry: false,
      },
      locationSchema,
    ),

  deleteLocation: (d: Delegation, organisationId: string, locationId: string) =>
    call(
      {
        operation: 'delete_location',
        method: 'DELETE',
        path: buildPath(routes.integrationApi.location, {
          organisationId,
          locationId,
        }),
        delegation: d,
        retry: false,
      },
      z.null(),
    ),

  /** The response's one-time device key is dropped by the schema: it never reaches a model or chat. */
  createDevice: (
    d: Delegation,
    organisationId: string,
    body: { name: string; template_id: string; location_id: string },
  ) =>
    call(
      {
        operation: 'create_device',
        method: 'POST',
        path: buildPath(routes.integrationApi.devices, { organisationId }),
        delegation: d,
        body,
        retry: false,
      },
      deviceSchema,
    ),

  updateDevice: (
    d: Delegation,
    organisationId: string,
    deviceId: string,
    body: { name?: string; template_id?: string; location_id?: string },
  ) =>
    call(
      {
        operation: 'update_device',
        method: 'PATCH',
        path: buildPath(routes.integrationApi.device, {
          organisationId,
          deviceId,
        }),
        delegation: d,
        body,
        retry: false,
      },
      deviceSchema,
    ),

  deleteDevice: (d: Delegation, organisationId: string, deviceId: string) =>
    call(
      {
        operation: 'delete_device',
        method: 'DELETE',
        path: buildPath(routes.integrationApi.device, {
          organisationId,
          deviceId,
        }),
        delegation: d,
        retry: false,
      },
      z.null(),
    ),

  createTemplate: (
    d: Delegation,
    organisationId: string,
    body: {
      name: string;
      description?: string | null;
      parameters: TemplateParameterInput[];
    },
  ) =>
    call(
      {
        operation: 'create_template',
        method: 'POST',
        path: buildPath(routes.integrationApi.templates, { organisationId }),
        delegation: d,
        body,
        retry: false,
      },
      templateSchema,
    ),

  updateTemplate: (
    d: Delegation,
    organisationId: string,
    templateId: string,
    body: { name?: string; description?: string | null },
  ) =>
    call(
      {
        operation: 'update_template',
        method: 'PATCH',
        path: buildPath(routes.integrationApi.template, {
          organisationId,
          templateId,
        }),
        delegation: d,
        body,
        retry: false,
      },
      templateSchema,
    ),

  replaceTemplateParameters: (
    d: Delegation,
    organisationId: string,
    templateId: string,
    parameters: TemplateParameterInput[],
  ) =>
    call(
      {
        operation: 'replace_template_parameters',
        method: 'PUT',
        path: buildPath(routes.integrationApi.templateParameters, {
          organisationId,
          templateId,
        }),
        delegation: d,
        body: { parameters },
        retry: false,
      },
      templateSchema,
    ),

  deleteTemplate: (d: Delegation, organisationId: string, templateId: string) =>
    call(
      {
        operation: 'delete_template',
        method: 'DELETE',
        path: buildPath(routes.integrationApi.template, {
          organisationId,
          templateId,
        }),
        delegation: d,
        retry: false,
      },
      z.null(),
    ),

  createDashboard: (
    d: Delegation,
    organisationId: string,
    body: {
      name: string;
      description?: string | null;
      scope: string;
      location_id?: string;
      device_id?: string;
      template_id?: string;
      time_range?: string;
      visibility?: string;
    },
  ) =>
    call(
      {
        operation: 'create_dashboard',
        method: 'POST',
        path: buildPath(routes.integrationApi.dashboards, { organisationId }),
        delegation: d,
        body,
        retry: false,
      },
      dashboardSchema,
    ),

  updateDashboard: (
    d: Delegation,
    organisationId: string,
    dashboardId: string,
    body: {
      name?: string;
      description?: string | null;
      time_range?: string;
      is_default?: boolean;
      visibility?: string;
    },
  ) =>
    call(
      {
        operation: 'update_dashboard',
        method: 'PATCH',
        path: buildPath(routes.integrationApi.dashboard, {
          organisationId,
          dashboardId,
        }),
        delegation: d,
        body,
        retry: false,
      },
      dashboardSchema,
    ),

  deleteDashboard: (d: Delegation, organisationId: string, dashboardId: string) =>
    call(
      {
        operation: 'delete_dashboard',
        method: 'DELETE',
        path: buildPath(routes.integrationApi.dashboard, {
          organisationId,
          dashboardId,
        }),
        delegation: d,
        retry: false,
      },
      z.null(),
    ),

  createWidget: (d: Delegation, organisationId: string, dashboardId: string, body: WidgetInput) =>
    call(
      {
        operation: 'create_widget',
        method: 'POST',
        path: buildPath(routes.integrationApi.dashboardWidgets, {
          organisationId,
          dashboardId,
        }),
        delegation: d,
        body,
        retry: false,
      },
      widgetSchema,
    ),

  updateWidget: (
    d: Delegation,
    organisationId: string,
    dashboardId: string,
    widgetId: string,
    body: WidgetInput,
  ) =>
    call(
      {
        operation: 'update_widget',
        method: 'PUT',
        path: buildPath(routes.integrationApi.dashboardWidget, {
          organisationId,
          dashboardId,
          widgetId,
        }),
        delegation: d,
        body,
        retry: false,
      },
      widgetSchema,
    ),

  deleteWidget: (d: Delegation, organisationId: string, dashboardId: string, widgetId: string) =>
    call(
      {
        operation: 'delete_widget',
        method: 'DELETE',
        path: buildPath(routes.integrationApi.dashboardWidget, {
          organisationId,
          dashboardId,
          widgetId,
        }),
        delegation: d,
        retry: false,
      },
      z.null(),
    ),

  updateSettings: (d: Delegation, organisationId: string, changes: unknown) =>
    call(
      {
        operation: 'update_settings',
        method: 'PATCH',
        path: buildPath(routes.integrationApi.settings, { organisationId }),
        delegation: d,
        body: changes,
        retry: false,
      },
      settingsSchema,
    ),

  reports: (d: Delegation, organisationId: string) =>
    call(
      {
        operation: 'reports',
        method: 'GET',
        path: buildPath(routes.integrationApi.reports, { organisationId }),
        delegation: d,
      },
      z.array(reportSummarySchema),
    ),

  report: (d: Delegation, organisationId: string, reportId: string) =>
    call(
      {
        operation: 'report',
        method: 'GET',
        path: buildPath(routes.integrationApi.report, {
          organisationId,
          reportId,
        }),
        delegation: d,
      },
      reportDetailSchema,
    ),

  reportRuns: (d: Delegation, organisationId: string, reportId: string) =>
    call(
      {
        operation: 'report_runs',
        method: 'GET',
        path: buildPath(routes.integrationApi.reportRuns, {
          organisationId,
          reportId,
        }),
        delegation: d,
      },
      z.array(reportRunSchema),
    ),

  /** The main server only accepts the requesting user as recipient for reports made here. */
  createReport: (d: Delegation, organisationId: string, body: unknown) =>
    call(
      {
        operation: 'create_report',
        method: 'POST',
        path: buildPath(routes.integrationApi.reports, { organisationId }),
        delegation: d,
        body,
        retry: false,
      },
      reportDetailSchema,
    ),

  /** Changes schedule, period, wording or blocks. Recipients and branding are kept as saved. */
  updateReport: (d: Delegation, organisationId: string, reportId: string, changes: unknown) =>
    call(
      {
        operation: 'update_report',
        method: 'PATCH',
        path: buildPath(routes.integrationApi.report, {
          organisationId,
          reportId,
        }),
        delegation: d,
        body: changes,
        retry: false,
      },
      reportDetailSchema,
    ),

  setReportEnabled: (d: Delegation, organisationId: string, reportId: string, enabled: boolean) =>
    call(
      {
        operation: 'set_report_enabled',
        method: 'PUT',
        path: buildPath(routes.integrationApi.reportEnabled, {
          organisationId,
          reportId,
        }),
        delegation: d,
        body: { enabled },
        retry: false,
      },
      reportSummarySchema,
    ),

  sendReport: (d: Delegation, organisationId: string, reportId: string) =>
    call(
      {
        operation: 'send_report',
        method: 'POST',
        path: buildPath(routes.integrationApi.reportSend, {
          organisationId,
          reportId,
        }),
        delegation: d,
        retry: false,
      },
      reportRunSchema,
    ),

  deleteReport: (d: Delegation, organisationId: string, reportId: string) =>
    call(
      {
        operation: 'delete_report',
        method: 'DELETE',
        path: buildPath(routes.integrationApi.report, {
          organisationId,
          reportId,
        }),
        delegation: d,
        retry: false,
      },
      z.null(),
    ),

  alerts: (d: Delegation, organisationId: string) =>
    call(
      {
        operation: 'alerts',
        method: 'GET',
        path: buildPath(routes.integrationApi.alerts, { organisationId }),
        delegation: d,
      },
      z.array(alertSummarySchema),
    ),

  alert: (d: Delegation, organisationId: string, alertId: string) =>
    call(
      {
        operation: 'alert',
        method: 'GET',
        path: buildPath(routes.integrationApi.alert, {
          organisationId,
          alertId,
        }),
        delegation: d,
      },
      alertDetailSchema,
    ),

  alertEvents: (d: Delegation, organisationId: string, alertId: string) =>
    call(
      {
        operation: 'alert_events',
        method: 'GET',
        path: buildPath(routes.integrationApi.alertEvents, {
          organisationId,
          alertId,
        }),
        delegation: d,
      },
      z.array(alertEventSchema),
    ),

  /** The main server only accepts the requesting user as recipient for alerts made here. */
  createAlert: (d: Delegation, organisationId: string, body: unknown) =>
    call(
      {
        operation: 'create_alert',
        method: 'POST',
        path: buildPath(routes.integrationApi.alerts, { organisationId }),
        delegation: d,
        body,
        retry: false,
      },
      alertDetailSchema,
    ),

  /** Changes the condition or timing. Recipients are kept as saved. */
  updateAlert: (d: Delegation, organisationId: string, alertId: string, changes: unknown) =>
    call(
      {
        operation: 'update_alert',
        method: 'PATCH',
        path: buildPath(routes.integrationApi.alert, {
          organisationId,
          alertId,
        }),
        delegation: d,
        body: changes,
        retry: false,
      },
      alertDetailSchema,
    ),

  setAlertEnabled: (d: Delegation, organisationId: string, alertId: string, enabled: boolean) =>
    call(
      {
        operation: 'set_alert_enabled',
        method: 'PUT',
        path: buildPath(routes.integrationApi.alertEnabled, {
          organisationId,
          alertId,
        }),
        delegation: d,
        body: { enabled },
        retry: false,
      },
      alertDetailSchema,
    ),

  deleteAlert: (d: Delegation, organisationId: string, alertId: string) =>
    call(
      {
        operation: 'delete_alert',
        method: 'DELETE',
        path: buildPath(routes.integrationApi.alert, {
          organisationId,
          alertId,
        }),
        delegation: d,
        retry: false,
      },
      z.null(),
    ),
};

export type VizibbleClient = typeof vizibble;
