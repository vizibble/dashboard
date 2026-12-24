import { skipToken, useQuery } from '@tanstack/react-query';

import { fetchDevice, fetchDevices, fetchDeviceStatus, fetchLocations } from './api';

export function useDevices(organisationId: string | undefined) {
  return useQuery({
    queryKey: ['devices', organisationId],
    queryFn: organisationId ? ({ signal }) => fetchDevices(organisationId, signal) : skipToken,
  });
}

export function useDevice(organisationId: string | undefined, deviceId: string | undefined) {
  return useQuery({
    queryKey: ['device', organisationId, deviceId],
    queryFn:
      organisationId && deviceId ? ({ signal }) => fetchDevice(organisationId, deviceId, signal) : skipToken,
  });
}

export function useDeviceStatuses(organisationId: string | undefined) {
  return useQuery({
    queryKey: ['device-statuses', organisationId],
    queryFn: organisationId ? ({ signal }) => fetchDeviceStatus(organisationId, signal) : skipToken,
    refetchInterval: 60_000,
  });
}

export function useLocations(organisationId: string | undefined) {
  return useQuery({
    queryKey: ['locations', organisationId],
    queryFn: organisationId ? ({ signal }) => fetchLocations(organisationId, signal) : skipToken,
  });
}

/** Status pill tone and label for a device's connectivity. */
export function connectivity(status: 'online' | 'offline' | 'never' | undefined) {
  if (status === 'online') {
    return { tone: 'green', label: 'Online' } as const;
  }
  if (status === 'offline') {
    return { tone: 'red', label: 'Offline' } as const;
  }

  return { tone: 'gray', label: 'Not seen' } as const;
}
