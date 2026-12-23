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

/** Activity from each device's own start until now, in the same order; skipped without a start. */
export function useFetchActivitiesSince(organisationId: string, starts: { deviceId: string; from?: Date }[]) {
  return useQueries({
    queries: starts.map(({ deviceId, from }) => activityQueries.since(organisationId, deviceId, from)),
  });
}
