import {
  alertDetailSchema,
  alertEnabledSchema,
  alertEventSchema,
  alertSummarySchema,
} from '@vizibble/shared/alerts';
import { buildPath, routes } from '@vizibble/shared/routes';

import { apiFetch } from '@/shared/lib/api';
import { withCache } from '@/shared/lib/offline-cache';

export function fetchAlerts(organisationId: string, signal?: AbortSignal) {
  const schema = alertSummarySchema.array();

  return withCache(`organisation:${organisationId}`, 'alerts', schema, () =>
    apiFetch(buildPath(routes.alerts.collection, { organisationId }), schema, { signal }),
  );
}

export function fetchAlert(organisationId: string, alertId: string, signal?: AbortSignal) {
  return apiFetch(buildPath(routes.alerts.item, { organisationId, alertId }), alertDetailSchema, { signal });
}

export function fetchAlertEvents(organisationId: string, alertId: string, signal?: AbortSignal) {
  return apiFetch(buildPath(routes.alerts.events, { organisationId, alertId }), alertEventSchema.array(), {
    signal,
  });
}

export function setAlertEnabled(organisationId: string, alertId: string, enabled: boolean) {
  return apiFetch(buildPath(routes.alerts.enabled, { organisationId, alertId }), alertEnabledSchema, {
    method: 'PUT',
    body: JSON.stringify({ enabled }),
  });
}
