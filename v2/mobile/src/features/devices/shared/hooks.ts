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
    refetchInterval: 60_000,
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
