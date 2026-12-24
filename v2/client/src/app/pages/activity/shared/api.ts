import {
  activitySchema,
  type CreateStopInput,
  stopSchema,
  type UpdateStopInput,
} from '@vizibble/shared/activity';
import type { TimeRange } from '@vizibble/shared/dashboards';
import { buildPath, routes } from '@vizibble/shared/routes';

import { api } from '@/app/shared/utils/api/api-request';

export type ActivityPeriod = { timeRange: TimeRange; timeFrom?: string | null; timeTo?: string | null };

export function getActivity(
  organisationId: string,
  deviceId: string,
  period: ActivityPeriod,
  signal?: AbortSignal,
) {
  const custom = period.timeRange === 'custom' && period.timeFrom && period.timeTo;

  return api.get(buildPath(routes.activity.device, { organisationId, deviceId }), activitySchema, {
    signal,
    params: custom
      ? { time_range: 'custom', from: period.timeFrom ?? '', to: period.timeTo ?? '' }
      : { time_range: period.timeRange },
  });
}

export function createStop(organisationId: string, deviceId: string, values: CreateStopInput) {
  return api.post(buildPath(routes.stops.device, { organisationId, deviceId }), values, stopSchema);
}

export function updateStop(organisationId: string, stopId: string, values: UpdateStopInput) {
  return api.patch(buildPath(routes.stops.item, { organisationId, stopId }), values, stopSchema);
}

export function deleteStop(organisationId: string, stopId: string) {
  return api.delete(buildPath(routes.stops.item, { organisationId, stopId }));
}
