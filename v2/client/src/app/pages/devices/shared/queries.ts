import { queryOptions } from '@tanstack/react-query';

import {
  type DeviceFilter,
  getDevice,
  getDevices,
  getDeviceStatuses,
  getFilteredDevices,
} from '@/app/pages/devices/shared/api';

/** Query definitions for devices. Keys: ['devices', organisationId, scope, ...params]. */
export const deviceQueries = {
  all: (organisationId: string) => ['devices', organisationId] as const,
  list: (organisationId: string) =>
    queryOptions({
      queryKey: [...deviceQueries.all(organisationId), 'list'] as const,
      queryFn: ({ signal }) => getDevices(organisationId, signal),
    }),
  /** Lives under 'list' so invalidating the list also refreshes every filtered view. */
  filtered: (organisationId: string, filter: DeviceFilter) =>
    queryOptions({
      queryKey: [...deviceQueries.all(organisationId), 'list', filter] as const,
      queryFn: ({ signal }) => getFilteredDevices(organisationId, filter, signal),
    }),
  statuses: (organisationId: string) =>
    queryOptions({
      queryKey: [...deviceQueries.all(organisationId), 'statuses'] as const,
      queryFn: ({ signal }) => getDeviceStatuses(organisationId, signal),
      refetchInterval: 60_000,
    }),
  detail: (organisationId: string, deviceId: string) =>
    queryOptions({
      queryKey: [...deviceQueries.all(organisationId), 'detail', deviceId] as const,
      queryFn: ({ signal }) => getDevice(organisationId, deviceId, signal),
    }),
};
