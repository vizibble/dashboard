import { alertEnabledSchema, alertSummarySchema } from '@vizibble/shared/alerts';
import { buildPath, routes } from '@vizibble/shared/routes';

import { apiFetch } from '@/shared/lib/api';
import { cacheRead, cacheWrite } from '@/shared/lib/offline-cache';

export async function fetchAlerts(organisationId: string, signal?: AbortSignal) {
  const path = buildPath(routes.alerts.collection, { organisationId });

  try {
    const data = await apiFetch(
      path,
      { method: 'GET' },
      (payload) => {
        const result = alertSummarySchema.array().safeParse(payload);

        if (!result.success) {
          throw new Error('The server returned an invalid alert response.');
        }

        return result.data;
      },
      signal,
    );

    cacheWrite(`organisation:${organisationId}`, 'alerts', data);

    return data;
  } catch (error) {
    const cached = cacheRead<unknown[]>(`organisation:${organisationId}`, 'alerts');

    if (cached) {
      const result = alertSummarySchema.array().safeParse(cached.data);

      if (result.success) {
        return result.data;
      }
    }
    throw error;
  }
}

export async function setAlertEnabled(organisationId: string, alertId: string, enabled: boolean) {
  const path = buildPath(routes.alerts.enabled, { organisationId, alertId });

  return apiFetch(
    path,
    {
      method: 'PUT',
      body: JSON.stringify({ enabled }),
    },
    (payload) => {
      const result = alertEnabledSchema.safeParse(payload);

      if (!result.success) {
        throw new Error('The server returned an invalid alert response.');
      }

      return result.data;
    },
  );
}
