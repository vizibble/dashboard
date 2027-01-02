import axios, { type AxiosInstance } from 'axios';
import CircuitBreaker from 'opossum';
import { z } from 'zod';

import { buildPath, routes } from '@vizibble/shared/routes';

import { logContext, logger } from '@/lib/core/logger';
import { env, urls } from '@/mcp/core/config';
import { recordDuration } from '@/mcp/core/stats';
import type { updateTemplateSchema } from '@/mcp/upstream/schemas';
import {
  activitySchema,
  alertDetailSchema,
  alertEventSchema,
  alertSummarySchema,
  analyticsBatchResultSchema,
  dashboardDetailSchema,
  dashboardSchema,
  deviceContextSchema,
  deviceSchema,
  discoveredMetricSchema,
  jobSchema,
  listOptionSchema,
  locationSchema,
  meSchema,
  organisationAccessSchema,
  parameterSchema,
  pickListSchema,
  readingsPageSchema,
  reportDetailSchema,
  reportRunSchema,
  reportSummarySchema,
  scopedDeviceListSchema,
  settingsSchema,
  stopSchema,
  templateSchema,
  templateSummarySchema,
  type AnalyticsQuery,
  type CreateJobsInput,
  type CreateOptionInput,
  type CreateRejectInput,
  type CreateStopInput,
  type CreateUnitInput,
  type SaveOptionInput,
  type SetContextInput,
  type StartJobInput,
  type TemplateParameterInput,
  type UpdateJobInput,
  type UpdateJobRunInput,
  type UpdateOrganisationSettingsInput,
  type UpdateStopInput,
  type WidgetInput,
  type WidgetLayoutInput,
} from '@/mcp/upstream/schemas';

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
  if (status === 401) {
    return 'delegation_revoked';
  }
  if (status === 403) {
    return 'forbidden';
  }
  if (status === 404) {
    return 'not_found';
  }
  if (status >= 400 && status < 500) {
    return 'invalid_request';
  }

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
  const serviceToken = env().VIZIBBLE_SERVICE_TOKEN ?? process.env.VERA_SERVICE_TOKEN ?? '';

  http ??= axios.create({
    baseURL: urls().apiBase,
    timeout: 8000,
    headers: {
      authorization: `Bearer ${serviceToken}`,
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

  if (requestId) {
    headers['x-request-id'] = requestId;
  }
  if (correlationId) {
    headers['x-correlation-id'] = correlationId;
  }
  if (tool) {
    headers['x-vizibble-tool'] = tool;
  }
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
      if (error instanceof VizibbleApiError) {
        throw error;
      }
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

async function call<T extends z.ZodType>(request: Request, schema: T): Promise<z.infer<T>> {
  let data: unknown;

  try {
    data = await breaker.fire(request);
  } catch (error) {
    if (error instanceof VizibbleApiError) {
      throw error;
    }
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

  activity: (
    d: Delegation,
    organisationId: string,
    deviceId: string,
    range: { time_range: string; time_from?: string; time_to?: string },
  ) =>
    call(
      {
        operation: 'activity',
        method: 'GET',
        path: buildPath(routes.integrationApi.activity, { organisationId, deviceId }),
        delegation: d,
        query: { time_range: range.time_range, from: range.time_from, to: range.time_to },
      },
      activitySchema,
    ),

  deviceContext: (d: Delegation, organisationId: string, deviceId: string) =>
    call(
      {
        operation: 'device_context',
        method: 'GET',
        path: buildPath(routes.integrationApi.deviceContext, { organisationId, deviceId }),
        delegation: d,
      },
      deviceContextSchema,
    ),

  setContext: (d: Delegation, organisationId: string, deviceId: string, body: SetContextInput) =>
    call(
      {
        operation: 'set_context',
        method: 'POST',
        path: buildPath(routes.integrationApi.deviceContext, { organisationId, deviceId }),
        delegation: d,
        body,
        retry: false,
      },
      deviceContextSchema,
    ),

  jobs: (
    d: Delegation,
    organisationId: string,
    query: { device_id?: string; from?: string; to?: string } = {},
  ) =>
    call(
      {
        operation: 'jobs',
        method: 'GET',
        path: buildPath(routes.integrationApi.jobs, { organisationId }),
        delegation: d,
        query,
      },
      z.array(jobSchema),
    ),

  job: (d: Delegation, organisationId: string, jobId: string) =>
    call(
      {
        operation: 'job',
        method: 'GET',
        path: buildPath(routes.integrationApi.job, { organisationId, jobId }),
        delegation: d,
      },
      jobSchema,
    ),

  createJobs: (d: Delegation, organisationId: string, body: CreateJobsInput) =>
    call(
      {
        operation: 'create_jobs',
        method: 'POST',
        path: buildPath(routes.integrationApi.jobs, { organisationId }),
        delegation: d,
        body,
        retry: false,
      },
      z.array(jobSchema),
    ),

  startJob: (d: Delegation, organisationId: string, jobId: string, body: StartJobInput) =>
    call(
      {
        operation: 'start_job',
        method: 'POST',
        path: buildPath(routes.integrationApi.jobStart, { organisationId, jobId }),
        delegation: d,
        body,
        retry: false,
      },
      jobSchema,
    ),

  updateJob: (d: Delegation, organisationId: string, jobId: string, body: UpdateJobInput) =>
    call(
      {
        operation: 'update_job',
        method: 'PATCH',
        path: buildPath(routes.integrationApi.job, { organisationId, jobId }),
        delegation: d,
        body,
        retry: false,
      },
      jobSchema,
    ),

  updateJobRun: (d: Delegation, organisationId: string, runId: string, body: UpdateJobRunInput) =>
    call(
      {
        operation: 'update_job_run',
        method: 'PATCH',
        path: buildPath(routes.integrationApi.jobRun, { organisationId, runId }),
        delegation: d,
        body,
        retry: false,
      },
      jobSchema,
    ),

  addJobRejects: (d: Delegation, organisationId: string, runId: string, body: CreateRejectInput) =>
    call(
      {
        operation: 'add_job_rejects',
        method: 'POST',
        path: buildPath(routes.integrationApi.jobRunRejects, { organisationId, runId }),
        delegation: d,
        body,
        retry: false,
      },
      jobSchema,
    ),

  deleteJob: (d: Delegation, organisationId: string, jobId: string) =>
    call(
      {
        operation: 'delete_job',
        method: 'DELETE',
        path: buildPath(routes.integrationApi.job, { organisationId, jobId }),
        delegation: d,
        retry: false,
      },
      z.null(),
    ),

  pickLists: (d: Delegation, organisationId: string) =>
    call(
      {
        operation: 'pick_lists',
        method: 'GET',
        path: buildPath(routes.integrationApi.lists, { organisationId }),
        delegation: d,
      },
      z.array(pickListSchema),
    ),

  createStop: (d: Delegation, organisationId: string, deviceId: string, body: CreateStopInput) =>
    call(
      {
        operation: 'create_stop',
        method: 'POST',
        path: buildPath(routes.integrationApi.deviceStops, { organisationId, deviceId }),
        delegation: d,
        body,
        retry: false,
      },
      stopSchema,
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
    scope: { device_ids?: string[]; location_ids?: string[]; template_ids?: string[] },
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

  parameters: (d: Delegation, organisationId: string) =>
    call(
      {
        operation: 'parameters',
        method: 'GET',
        path: buildPath(routes.integrationApi.parameters, {
          organisationId,
        }),
        delegation: d,
      },
      z.array(parameterSchema),
    ),

  createParameter: (
    d: Delegation,
    organisationId: string,
    body: {
      key: string;
      label: string;
      kind?: 'reading' | 'context';
      data_type: string;
      unit?: string | null;
      symbol?: string | null;
      is_counter?: boolean;
      adds_up?: boolean;
      uses_list?: boolean;
    },
  ) =>
    call(
      {
        operation: 'create_parameter',
        method: 'POST',
        path: buildPath(routes.integrationApi.parameters, {
          organisationId,
        }),
        delegation: d,
        body,
        retry: false,
      },
      parameterSchema,
    ),

  createUnit: (d: Delegation, organisationId: string, body: CreateUnitInput) =>
    call(
      {
        operation: 'create_unit',
        method: 'POST',
        path: buildPath(routes.integrationApi.units, { organisationId }),
        delegation: d,
        body,
        retry: false,
      },
      parameterSchema,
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
    body: z.input<typeof updateTemplateSchema>,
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
      // The server answers with the whole dashboard.
      dashboardDetailSchema,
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
      // The server answers with the whole dashboard.
      dashboardDetailSchema,
    ),

  updateLayout: (
    d: Delegation,
    organisationId: string,
    dashboardId: string,
    widgets: WidgetLayoutInput['widgets'],
  ) =>
    call(
      {
        operation: 'update_layout',
        method: 'PUT',
        path: buildPath(routes.integrationApi.dashboardLayout, { organisationId, dashboardId }),
        delegation: d,
        body: { widgets },
        retry: false,
      },
      dashboardDetailSchema,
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

  updateLocation: (d: Delegation, organisationId: string, locationId: string, body: { name: string }) =>
    call(
      {
        operation: 'update_location',
        method: 'PATCH',
        path: buildPath(routes.integrationApi.location, { organisationId, locationId }),
        delegation: d,
        body,
        retry: false,
      },
      locationSchema,
    ),

  deleteLocation: (d: Delegation, organisationId: string, locationId: string) =>
    call(
      {
        operation: 'delete_location',
        method: 'DELETE',
        path: buildPath(routes.integrationApi.location, { organisationId, locationId }),
        delegation: d,
        retry: false,
      },
      z.null(),
    ),

  deleteDevice: (d: Delegation, organisationId: string, deviceId: string) =>
    call(
      {
        operation: 'delete_device',
        method: 'DELETE',
        path: buildPath(routes.integrationApi.device, { organisationId, deviceId }),
        delegation: d,
        retry: false,
      },
      z.null(),
    ),

  deleteTemplate: (d: Delegation, organisationId: string, templateId: string) =>
    call(
      {
        operation: 'delete_template',
        method: 'DELETE',
        path: buildPath(routes.integrationApi.template, { organisationId, templateId }),
        delegation: d,
        retry: false,
      },
      z.null(),
    ),

  deleteDashboard: (d: Delegation, organisationId: string, dashboardId: string) =>
    call(
      {
        operation: 'delete_dashboard',
        method: 'DELETE',
        path: buildPath(routes.integrationApi.dashboard, { organisationId, dashboardId }),
        delegation: d,
        retry: false,
      },
      z.null(),
    ),

  updateSettings: (d: Delegation, organisationId: string, body: UpdateOrganisationSettingsInput) =>
    call(
      {
        operation: 'update_settings',
        method: 'PATCH',
        path: buildPath(routes.integrationApi.settings, { organisationId }),
        delegation: d,
        body,
        retry: false,
      },
      settingsSchema,
    ),

  createListEntry: (d: Delegation, organisationId: string, body: CreateOptionInput) =>
    call(
      {
        operation: 'create_list_entry',
        method: 'POST',
        path: buildPath(routes.integrationApi.lists, { organisationId }),
        delegation: d,
        body,
        retry: false,
      },
      listOptionSchema,
    ),

  updateListEntry: (d: Delegation, organisationId: string, optionId: string, body: SaveOptionInput) =>
    call(
      {
        operation: 'update_list_entry',
        method: 'PATCH',
        path: buildPath(routes.integrationApi.listEntry, { organisationId, optionId }),
        delegation: d,
        body,
        retry: false,
      },
      listOptionSchema,
    ),

  deleteListEntry: (d: Delegation, organisationId: string, optionId: string) =>
    call(
      {
        operation: 'delete_list_entry',
        method: 'DELETE',
        path: buildPath(routes.integrationApi.listEntry, { organisationId, optionId }),
        delegation: d,
        retry: false,
      },
      z.null(),
    ),

  updateStop: (d: Delegation, organisationId: string, stopId: string, body: UpdateStopInput) =>
    call(
      {
        operation: 'update_stop',
        method: 'PATCH',
        path: buildPath(routes.integrationApi.stop, { organisationId, stopId }),
        delegation: d,
        body,
        retry: false,
      },
      stopSchema,
    ),

  deleteStop: (d: Delegation, organisationId: string, stopId: string) =>
    call(
      {
        operation: 'delete_stop',
        method: 'DELETE',
        path: buildPath(routes.integrationApi.stop, { organisationId, stopId }),
        delegation: d,
        retry: false,
      },
      z.null(),
    ),

  /** Answers with the job as it is without the entry. */
  deleteJobReject: (d: Delegation, organisationId: string, runId: string, rejectId: string) =>
    call(
      {
        operation: 'delete_job_reject',
        method: 'DELETE',
        path: buildPath(routes.integrationApi.jobRunReject, { organisationId, runId, rejectId }),
        delegation: d,
        retry: false,
      },
      jobSchema,
    ),

  duplicateReport: (d: Delegation, organisationId: string, reportId: string) =>
    call(
      {
        operation: 'duplicate_report',
        method: 'POST',
        path: buildPath(routes.integrationApi.reportDuplicate, { organisationId, reportId }),
        delegation: d,
        retry: false,
      },
      reportDetailSchema,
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

  /** Changes schedule, period, wording or dashboard. Recipients are kept as saved. */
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
