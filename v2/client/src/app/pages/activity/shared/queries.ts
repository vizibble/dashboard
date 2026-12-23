import { queryOptions, skipToken } from '@tanstack/react-query';

import { type ActivityPeriod, getActivity } from '@/app/pages/activity/shared/api';

/** Keys: ['activity', organisationId, ...]. Stops change losses, so any change refreshes all of them. */
export const activityQueries = {
  all: (organisationId: string) => ['activity', organisationId] as const,
  activity: (organisationId: string, deviceId: string, period: ActivityPeriod) =>
    queryOptions({
      queryKey: [...activityQueries.all(organisationId), 'activity', deviceId, period] as const,
      queryFn: ({ signal }) => getActivity(organisationId, deviceId, period, signal),
      refetchInterval: 60_000,
    }),
  /** From `from` until now. "Now" is read on each fetch, so the key stays the same between renders. */
  since: (organisationId: string, deviceId: string, from: Date | undefined) =>
    queryOptions({
      queryKey: [...activityQueries.all(organisationId), 'since', deviceId, from?.toISOString()] as const,
      queryFn: from
        ? ({ signal }) =>
            getActivity(
              organisationId,
              deviceId,
              { timeRange: 'custom', timeFrom: from.toISOString(), timeTo: new Date().toISOString() },
              signal,
            )
        : skipToken,
      refetchInterval: 60_000,
    }),
};
