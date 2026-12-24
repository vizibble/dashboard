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
