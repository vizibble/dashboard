import {
  analyticsBatchResultSchema,
  deviceStatusListSchema,
  discoveredMetricSchema,
  type AnalyticsQuery,
} from '@vizibble/shared/analytics';
import { deviceContextSchema } from '@vizibble/shared/context';
import { deviceDetailSchema, deviceSchema } from '@vizibble/shared/devices';
import { locationSchema } from '@vizibble/shared/locations';
import { buildPath, routes } from '@vizibble/shared/routes';

import { apiFetch } from '@/shared/lib/api';
import { withCache } from '@/shared/lib/offline-cache';

export function fetchDevices(organisationId: string, signal?: AbortSignal) {
  const schema = deviceSchema.array();

  return withCache(`organisation:${organisationId}`, 'devices', schema, () =>
    apiFetch(buildPath(routes.devices.collection, { organisationId }), schema, { signal }),
  );
}

export function fetchLocations(organisationId: string, signal?: AbortSignal) {
  return apiFetch(buildPath(routes.locations.collection, { organisationId }), locationSchema.array(), {
    signal,
  });
}

export function fetchDeviceStatus(organisationId: string, signal?: AbortSignal) {
  return apiFetch(buildPath(routes.analytics.devices, { organisationId }), deviceStatusListSchema, {
    signal,
  });
}

export function fetchDevice(organisationId: string, deviceId: string, signal?: AbortSignal) {
  return apiFetch(buildPath(routes.devices.item, { organisationId, deviceId }), deviceDetailSchema, {
    signal,
  });
}

export function fetchDeviceContext(organisationId: string, deviceId: string, signal?: AbortSignal) {
  return apiFetch(buildPath(routes.context.device, { organisationId, deviceId }), deviceContextSchema, {
    signal,
  });
}

/** What the devices measure, with the names and units people gave them. */
export function fetchMetrics(organisationId: string, deviceIds: string[], signal?: AbortSignal) {
  return apiFetch(buildPath(routes.analytics.metrics, { organisationId }), discoveredMetricSchema.array(), {
    method: 'POST',
    body: JSON.stringify({ scope: { device_ids: deviceIds } }),
    signal,
  });
}

export function fetchReadings(organisationId: string, queries: AnalyticsQuery[], signal?: AbortSignal) {
  return apiFetch(buildPath(routes.analytics.query, { organisationId }), analyticsBatchResultSchema, {
    method: 'POST',
    body: JSON.stringify({ queries }),
    signal,
  });
}
