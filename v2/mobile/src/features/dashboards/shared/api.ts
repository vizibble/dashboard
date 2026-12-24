import {
  analyticsBatchResultSchema,
  analyticsBatchSchema,
  type AnalyticsBatchInput,
} from '@vizibble/shared/analytics';
import { dashboardDetailSchema, dashboardSchema } from '@vizibble/shared/dashboards';
import { buildPath, routes } from '@vizibble/shared/routes';

import { apiFetch } from '@/shared/lib/api';
import { cacheRead, cacheWrite } from '@/shared/lib/offline-cache';

export async function fetchDashboards(organisationId: string, signal?: AbortSignal) {
  const path = buildPath(routes.dashboards.collection, { organisationId });

  try {
    const data = await apiFetch(
      `${path}?scope=organisation`,
      { method: 'GET' },
      (payload) => {
        const result = dashboardSchema.array().safeParse(payload);

        if (!result.success) {
          throw new Error('The server returned an invalid dashboard response.');
        }

        return result.data;
      },
      signal,
    );

    cacheWrite(`organisation:${organisationId}`, 'dashboards', data);

    return data;
  } catch (error) {
    const cached = cacheRead<unknown[]>(`organisation:${organisationId}`, 'dashboards');

    if (cached) {
      const result = dashboardSchema.array().safeParse(cached.data);

      if (result.success) {
        return result.data;
      }
    }
    throw error;
  }
}

export async function fetchDashboard(organisationId: string, dashboardId: string, signal?: AbortSignal) {
  const path = buildPath(routes.dashboards.item, { organisationId, dashboardId });

  try {
    const data = await apiFetch(
      path,
      { method: 'GET' },
      (payload) => {
        const result = dashboardDetailSchema.safeParse(payload);

        if (!result.success) {
          throw new Error('The server returned an invalid dashboard response.');
        }

        return result.data;
      },
      signal,
    );

    cacheWrite(`organisation:${organisationId}`, `dashboard:${dashboardId}`, data);

    return data;
  } catch (error) {
    const cached = cacheRead<unknown>(`organisation:${organisationId}`, `dashboard:${dashboardId}`);

    if (cached) {
      const result = dashboardDetailSchema.safeParse(cached.data);

      if (result.success) {
        return result.data;
      }
    }
    throw error;
  }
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

  const path = buildPath(routes.analytics.query, { organisationId });

  return apiFetch(
    path,
    { method: 'POST', body: JSON.stringify(parsed.data) },
    (payload) => {
      const result = analyticsBatchResultSchema.safeParse(payload);

      if (!result.success) {
        throw new Error('The server returned an invalid analytics response.');
      }

      return result.data;
    },
    signal,
  );
}
