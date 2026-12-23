import { deviceStatusListSchema } from '@vizibble/shared/analytics';
import { deviceDetailSchema, deviceSchema, deviceWithKeySchema } from '@vizibble/shared/devices';
import { buildPath, routes } from '@vizibble/shared/routes';

import type { CreateDeviceInput, UpdateDeviceInput } from '@/app/pages/devices/shared/types';
import { api } from '@/app/shared/utils/api/api-request';

export function getDevices(organisationId: string, signal?: AbortSignal) {
  return api.get(buildPath(routes.devices.collection, { organisationId }), deviceSchema.array(), { signal });
}

/** Server-side device filter: by location or by template. */
export type DeviceFilter = { location_id: string } | { template_id: string };

export function getFilteredDevices(organisationId: string, filter: DeviceFilter, signal?: AbortSignal) {
  const path = buildPath(routes.devices.collection, { organisationId });

  return api.get(`${path}?${new URLSearchParams(filter).toString()}`, deviceSchema.array(), { signal });
}

/** Connection status (online, offline, never seen) and last reading time of every device. */
export function getDeviceStatuses(organisationId: string, signal?: AbortSignal) {
  return api.get(buildPath(routes.analytics.devices, { organisationId }), deviceStatusListSchema, { signal });
}

export function getDevice(organisationId: string, deviceId: string, signal?: AbortSignal) {
  return api.get(buildPath(routes.devices.item, { organisationId, deviceId }), deviceDetailSchema, {
    signal,
  });
}

export function createDevice(organisationId: string, values: CreateDeviceInput) {
  return api.post(buildPath(routes.devices.collection, { organisationId }), values, deviceWithKeySchema);
}

export function updateDevice(organisationId: string, deviceId: string, values: UpdateDeviceInput) {
  return api.patch(buildPath(routes.devices.item, { organisationId, deviceId }), values, deviceSchema);
}

export function deleteDevice(organisationId: string, deviceId: string) {
  return api.delete(buildPath(routes.devices.item, { organisationId, deviceId }));
}

/** Issues a new key; the old one stops working at once. */
export function rotateDeviceKey(organisationId: string, deviceId: string) {
  return api.post(buildPath(routes.devices.rotateKey, { organisationId, deviceId }), {}, deviceWithKeySchema);
}
