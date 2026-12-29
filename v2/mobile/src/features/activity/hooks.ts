import { queryOptions, skipToken, useQuery } from '@tanstack/react-query';
import { activitySchema, type Activity } from '@vizibble/shared/activity';
import type { DeviceStatus } from '@vizibble/shared/analytics';
import type { TimeRange } from '@vizibble/shared/dashboards';
import { connectivity, formatDuration, STATE_LABELS } from '@vizibble/shared/format';
import { buildPath, routes } from '@vizibble/shared/routes';

import { apiFetch } from '@/shared/lib/api';

type Period = { timeRange: TimeRange; from?: string; to?: string };

export function activityQuery(
  organisationId: string | undefined,
  deviceId: string | undefined,
  { timeRange, from, to }: Period,
) {
  const params = new URLSearchParams({ time_range: timeRange });

  if (timeRange === 'custom' && from && to) {
    params.set('from', from);
    params.set('to', to);
  }
  const search = params.toString();

  return queryOptions({
    queryKey: ['activity', organisationId, deviceId, search],
    queryFn:
      organisationId && deviceId
        ? ({ signal }) =>
            apiFetch(
              `${buildPath(routes.activity.device, { organisationId, deviceId })}?${search}`,
              activitySchema,
              { signal },
            )
        : skipToken,
    refetchInterval: 60_000,
  });
}

/** Today's running, idle and off time of one device. */
export const useActivityToday = (organisationId: string | undefined, deviceId: string | undefined) =>
  useQuery(activityQuery(organisationId, deviceId, { timeRange: 'today' }));

const TONES = { running: 'green', idle: 'orange', off: 'red' } as const;

/** Running, idle or off for a device that sends data; otherwise only whether it is connected. */
export function deviceNow(status: DeviceStatus['status'] | undefined, activity: Activity | undefined) {
  const last = activity?.has_rule ? activity.periods.at(-1) : undefined;

  if (status !== 'online' || !activity || !last) {
    return { ...connectivity(status), since: undefined };
  }

  return {
    tone: TONES[last.state],
    label: STATE_LABELS[last.state],
    // A state that was already there when the day began started at an unknown time.
    since:
      last.from > activity.from
        ? formatDuration((activity.to.getTime() - last.from.getTime()) / 1000)
        : undefined,
  };
}
