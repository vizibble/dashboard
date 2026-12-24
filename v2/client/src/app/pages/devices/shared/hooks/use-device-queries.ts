import { skipToken, useQuery } from '@tanstack/react-query';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import type { DeviceFilter } from '@/app/pages/devices/shared/api';
import { deviceQueries } from '@/app/pages/devices/shared/queries';

export function useFetchDevices(organisationId: string) {
  return useQuery(deviceQueries.list(organisationId));
}

/** Devices in one spot or using one template, filtered by the server. */
export function useFetchFilteredDevices(organisationId: string, filter: DeviceFilter, enabled = true) {
  return useQuery({ ...deviceQueries.filtered(organisationId, filter), enabled });
}

export function useFetchDevice(organisationId: string, deviceId: string | undefined) {
  const options = deviceQueries.detail(organisationId, deviceId ?? '');

  return useQuery({ ...options, queryFn: deviceId ? options.queryFn : skipToken });
}

/** Connection status of every device, refreshed each minute. */
export function useFetchDeviceStatuses(organisationId: string) {
  return useQuery(deviceQueries.statuses(organisationId));
}

/** Connection status of one device, from the shared status list. */
export function useDeviceStatus(deviceId: string) {
  const { organisation } = useOrganisationContext();

  const { data } = useFetchDeviceStatuses(organisation.id);

  return data?.devices.find((item) => item.id === deviceId);
}
