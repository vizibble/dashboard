import { keepPreviousData, queryOptions } from '@tanstack/react-query';

import { getDeviceContext, getJobs, getJobSchedule } from '@/app/pages/jobs/shared/api';

export const jobQueries = {
  all: (organisationId: string) => ['jobs', organisationId] as const,
  list: (organisationId: string) =>
    queryOptions({
      queryKey: [...jobQueries.all(organisationId), 'list'] as const,
      queryFn: ({ signal }) => getJobs(organisationId, signal),
      // Colleagues start and end jobs from other phones.
      refetchInterval: 60_000,
    }),
  /** Without a date: the production day it is now. */
  schedule: (organisationId: string, params: { date?: string; days: number }) =>
    queryOptions({
      queryKey: [...jobQueries.all(organisationId), 'schedule', params] as const,
      queryFn: ({ signal }) => getJobSchedule(organisationId, params, signal),
      refetchInterval: 60_000,
      // The board stays in place while the next day loads.
      placeholderData: keepPreviousData,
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
