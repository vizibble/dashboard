import {
  alertDetailSchema,
  alertEventSchema,
  alertPreviewSchema,
  alertSummarySchema,
} from '@vizibble/shared/alerts';
import { buildPath, routes } from '@vizibble/shared/routes';
import { z } from 'zod';

import type { AlertInput } from '@/app/pages/alerts/shared/types';
import { api } from '@/app/shared/utils/api/api-request';

export function getAlerts(organisationId: string, signal?: AbortSignal) {
  return api.get(buildPath(routes.alerts.collection, { organisationId }), alertSummarySchema.array(), {
    signal,
  });
}

export function getAlert(organisationId: string, alertId: string, signal?: AbortSignal) {
  return api.get(buildPath(routes.alerts.item, { organisationId, alertId }), alertDetailSchema, { signal });
}

export function getAlertEvents(organisationId: string, alertId: string, signal?: AbortSignal) {
  return api.get(buildPath(routes.alerts.events, { organisationId, alertId }), alertEventSchema.array(), {
    signal,
  });
}

export function previewAlert(organisationId: string, values: AlertInput, signal?: AbortSignal) {
  return api.post(buildPath(routes.alerts.preview, { organisationId }), values, alertPreviewSchema, {
    signal,
  });
}

export function createAlert(organisationId: string, values: AlertInput) {
  return api.post(buildPath(routes.alerts.collection, { organisationId }), values, alertDetailSchema);
}

export function updateAlert(organisationId: string, alertId: string, values: AlertInput) {
  return api.put(buildPath(routes.alerts.item, { organisationId, alertId }), values, alertDetailSchema);
}

export function setAlertEnabled(organisationId: string, alertId: string, enabled: boolean) {
  return api.put(
    buildPath(routes.alerts.enabled, { organisationId, alertId }),
    { enabled },
    alertDetailSchema,
  );
}

export function deleteAlert(organisationId: string, alertId: string) {
  return api.delete(buildPath(routes.alerts.item, { organisationId, alertId }));
}

/** 204: the test is sent to the signed-in user before the request returns. */
export function sendTestAlert(organisationId: string, alertId: string) {
  return api.post(buildPath(routes.alerts.test, { organisationId, alertId }), undefined, z.undefined());
}
