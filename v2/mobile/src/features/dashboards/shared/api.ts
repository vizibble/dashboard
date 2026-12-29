import {
  analyticsBatchResultSchema,
  analyticsBatchSchema,
  type AnalyticsBatchInput,
} from '@vizibble/shared/analytics';
import { dashboardDetailSchema, dashboardSchema } from '@vizibble/shared/dashboards';
import { buildPath, routes } from '@vizibble/shared/routes';

import { apiFetch } from '@/shared/lib/api';
import { withCache } from '@/shared/lib/offline-cache';

/** The organisation's dashboards, or those made for one device. */
export function fetchDashboards(organisationId: string, deviceId?: string, signal?: AbortSignal) {
  const schema = dashboardSchema.array();

  const path = buildPath(routes.dashboards.collection, { organisationId });

  const search = deviceId ? `scope=device&device_id=${encodeURIComponent(deviceId)}` : 'scope=organisation';

  const cacheKey = deviceId ? `dashboards:${deviceId}` : 'dashboards';

  return withCache(`organisation:${organisationId}`, cacheKey, schema, () =>
    apiFetch(`${path}?${search}`, schema, { signal }),
  );
}

export function fetchDashboard(organisationId: string, dashboardId: string, signal?: AbortSignal) {
  const path = buildPath(routes.dashboards.item, { organisationId, dashboardId });

  return withCache(`organisation:${organisationId}`, `dashboard:${dashboardId}`, dashboardDetailSchema, () =>
    apiFetch(path, dashboardDetailSchema, { signal }),
  );
}

export async function fetchDashboardAnalytics(
  organisationId: string,
  input: AnalyticsBatchInput,
  signal?: AbortSignal,
) {
  const parsed = analyticsBatchSchema.safeParse(input);

  if (!parsed.success) {
    throw new Error('The dashboard query was invalid.');
  }

  return apiFetch(buildPath(routes.analytics.query, { organisationId }), analyticsBatchResultSchema, {
    method: 'POST',
    body: JSON.stringify(parsed.data),
    signal,
  });
}
