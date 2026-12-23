import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { CreateStopInput } from '@vizibble/shared/activity';

import { createStop, deleteStop, updateStop } from '@/app/pages/activity/shared/api';
import { activityQueries } from '@/app/pages/activity/shared/queries';

/** Stops change losses, so every activity query is refreshed. */
export function useInvalidateActivity(organisationId: string) {
  const queryClient = useQueryClient();

  return () => queryClient.invalidateQueries({ queryKey: activityQueries.all(organisationId) });
}

export function useSaveStop(organisationId: string, deviceId: string) {
  const onSuccess = useInvalidateActivity(organisationId);

  return useMutation({
    mutationFn: ({ stopId, values }: { stopId?: string; values: CreateStopInput }) =>
      stopId ? updateStop(organisationId, stopId, values) : createStop(organisationId, deviceId, values),
    onSuccess,
  });
}

export function useDeleteStop(organisationId: string) {
  const onSuccess = useInvalidateActivity(organisationId);

  return useMutation({ mutationFn: (stopId: string) => deleteStop(organisationId, stopId), onSuccess });
}

/** The same stop on several devices, e.g. a power cut. Resolves to how many could not be saved. */
export function useSaveStops(organisationId: string) {
  const onSuccess = useInvalidateActivity(organisationId);

  return useMutation({
    mutationFn: async ({ deviceIds, values }: { deviceIds: string[]; values: CreateStopInput }) => {
      const results = await Promise.allSettled(
        deviceIds.map((deviceId) => createStop(organisationId, deviceId, values)),
      );

      return results.filter((result) => result.status === 'rejected').length;
    },
    onSuccess,
  });
}
