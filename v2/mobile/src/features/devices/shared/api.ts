import { deviceStatusListSchema } from '@vizibble/shared/analytics';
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
