import { useQueries, useQuery } from '@tanstack/react-query';

import type { ActivityPeriod } from '@/app/pages/activity/shared/api';
import { activityQueries } from '@/app/pages/activity/shared/queries';

export function useFetchActivity(organisationId: string, deviceId: string, period: ActivityPeriod) {
  return useQuery(activityQueries.activity(organisationId, deviceId, period));
}

/** One per device, in the same order. */
export function useFetchActivities(organisationId: string, deviceIds: string[], period: ActivityPeriod) {
  return useQueries({
    queries: deviceIds.map((deviceId) => activityQueries.activity(organisationId, deviceId, period)),
  });
}

/**
 * One per device, over [from, to) as far as that has passed, in the same order. Nothing is asked without a
 * range or for one in the future.
 */
export function useFetchActivitiesIn(
  organisationId: string,
  deviceIds: string[],
  range: { from: Date; to: Date } | undefined,
  now: Date,
) {
  return useQueries({
    queries: deviceIds.map((deviceId) =>
      range && range.to <= now
        ? activityQueries.activity(organisationId, deviceId, {
            timeRange: 'custom',
            timeFrom: range.from.toISOString(),
            timeTo: range.to.toISOString(),
          })
        : activityQueries.since(organisationId, deviceId, range && range.from < now ? range.from : undefined),
    ),
  });
}
