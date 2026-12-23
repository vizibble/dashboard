import { useQueries, useQuery } from '@tanstack/react-query';

import type { ActivityPeriod } from '@/app/pages/activity/shared/api';
import { activityQueries } from '@/app/pages/activity/shared/queries';

export function useFetchActivity(organisationId: string, deviceId: string, period: ActivityPeriod) {
  return useQuery(activityQueries.activity(organisationId, deviceId, period));
}

export function useFetchActivitySince(organisationId: string, deviceId: string, from: Date | undefined) {
  return useQuery(activityQueries.since(organisationId, deviceId, from));
}

/** One per device, in the same order. */
export function useFetchActivities(organisationId: string, deviceIds: string[], period: ActivityPeriod) {
  return useQueries({
    queries: deviceIds.map((deviceId) => activityQueries.activity(organisationId, deviceId, period)),
  });
}
