import { deviceStatusListSchema } from '@vizibble/shared/analytics';
import { deviceSchema } from '@vizibble/shared/devices';
import { locationSchema } from '@vizibble/shared/locations';
import { buildPath, routes } from '@vizibble/shared/routes';

import { apiFetch } from '@/shared/lib/api';
import { cacheRead, cacheWrite } from '@/shared/lib/offline-cache';

export async function fetchDevices(organisationId: string, signal?: AbortSignal) {
  const path = buildPath(routes.devices.collection, { organisationId });

  try {
    const data = await apiFetch(
      path,
      { method: 'GET' },
      (payload) => {
        const result = deviceSchema.array().safeParse(payload);

        if (!result.success) {
          throw new Error('The server returned an invalid device response.');
        }

        return result.data;
      },
      signal,
    );

    cacheWrite(`organisation:${organisationId}`, 'devices', data);

    return data;
  } catch (error) {
    const cached = cacheRead<unknown[]>(`organisation:${organisationId}`, 'devices');

    if (cached) {
      const result = deviceSchema.array().safeParse(cached.data);

      if (result.success) {
        return result.data;
      }
    }
    throw error;
  }
}

export async function fetchLocations(organisationId: string, signal?: AbortSignal) {
  const path = buildPath(routes.locations.collection, { organisationId });

  return apiFetch(
    path,
    { method: 'GET' },
    (payload) => {
      const result = locationSchema.array().safeParse(payload);

      if (!result.success) {
        throw new Error('The server returned an invalid location response.');
      }

      return result.data;
    },
    signal,
  );
}

export async function fetchDeviceStatus(organisationId: string, signal?: AbortSignal) {
  const path = buildPath(routes.analytics.devices, { organisationId });

  return apiFetch(
    path,
    { method: 'GET' },
    (payload) => {
      const result = deviceStatusListSchema.safeParse(payload);

      if (!result.success) {
        throw new Error('The server returned an invalid device status response.');
      }

      return result.data;
    },
    signal,
  );
}

export async function fetchDevice(organisationId: string, deviceId: string, signal?: AbortSignal) {
  const path = buildPath(routes.devices.item, { organisationId, deviceId });

  return apiFetch(
    path,
    { method: 'GET' },
    (payload) => {
      const result = deviceSchema.safeParse(payload);

      if (!result.success) {
        throw new Error('The server returned an invalid device response.');
      }

      return result.data;
    },
    signal,
  );
}
