import { getDeviceContext, getJobCards } from '@/app/pages/job-cards/shared/api';
import { queryOptions } from '@tanstack/react-query';

export const jobCardQueries = {
  all: (organisationId: string) => ['job-cards', organisationId] as const,
  list: (organisationId: string, deviceId?: string) =>
    queryOptions({
      queryKey: [...jobCardQueries.all(organisationId), deviceId ?? 'all'],
      queryFn: ({ signal }) => getJobCards(organisationId, deviceId, signal),
      // Colleagues start and end jobs from other phones.
      refetchInterval: 60_000,
    }),
};

/** Keys: ['context', organisationId, ...]. Any change refreshes all of them and activity (OEE reads context). */
export const contextQueries = {
  all: (organisationId: string) => ['context', organisationId] as const,
  device: (organisationId: string, deviceId: string) =>
    queryOptions({
      queryKey: [...contextQueries.all(organisationId), 'device', deviceId] as const,
      queryFn: ({ signal }) => getDeviceContext(organisationId, deviceId, signal),
      refetchInterval: 60_000,
    }),
};
