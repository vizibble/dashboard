import { skipToken, useQuery } from '@tanstack/react-query';

import type { DeviceFilter } from '@/app/pages/devices/shared/api';
import { deviceQueries } from '@/app/pages/devices/shared/queries';

export function useFetchDevices(organisationId: string) {
  const query = useQuery(deviceQueries.list(organisationId));

  return query;
}

/** Devices in one spot or using one template, filtered by the server. */
export function useFetchFilteredDevices(organisationId: string, filter: DeviceFilter, enabled = true) {
  return useQuery({ ...deviceQueries.filtered(organisationId, filter), enabled });
}

export function useFetchDevice(organisationId: string, deviceId: string | undefined) {
  const options = deviceQueries.detail(organisationId, deviceId ?? '');

  const query = useQuery({ ...options, queryFn: deviceId ? options.queryFn : skipToken });

  return query;
}
