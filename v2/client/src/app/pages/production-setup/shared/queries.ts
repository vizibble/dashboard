import { activityQueries } from '@/app/pages/activity/shared/queries';
import { getPickLists, getStopReasons } from '@/app/pages/production-setup/shared/api';
import { queryOptions } from '@tanstack/react-query';

/** Keyed under activity, so renaming a reason also refreshes the stops that show it. */
export const stopReasonQueries = {
  list: (organisationId: string) =>
    queryOptions({
      queryKey: [...activityQueries.all(organisationId), 'stop-reasons'] as const,
      queryFn: ({ signal }) => getStopReasons(organisationId, signal),
    }),
};

export const listQueries = {
  all: (organisationId: string) => ['lists', organisationId] as const,
  list: (organisationId: string) =>
    queryOptions({
      queryKey: listQueries.all(organisationId),
      queryFn: ({ signal }) => getPickLists(organisationId, signal),
    }),
};
