import { useMutation } from '@tanstack/react-query';
import type { CreateStopReasonInput, UpdateStopReasonInput } from '@vizibble/shared/activity';

import { useInvalidateActivity } from '@/app/pages/activity/shared/hooks/use-activity-mutations';
import {
  createStopReason,
  deleteStopReason,
  updateStopReason,
} from '@/app/pages/production-setup/shared/api';

export function useSaveStopReason(organisationId: string) {
  const onSuccess = useInvalidateActivity(organisationId);

  return useMutation({
    mutationFn: ({ reasonId, values }: { reasonId?: string; values: CreateStopReasonInput }) =>
      reasonId
        ? updateStopReason(organisationId, reasonId, values satisfies UpdateStopReasonInput)
        : createStopReason(organisationId, values),
    onSuccess,
  });
}

/** Adds several reasons at once; names that already exist are skipped by the server. */
export function useAddStopReasons(organisationId: string) {
  const onSuccess = useInvalidateActivity(organisationId);

  return useMutation({
    mutationFn: (reasons: CreateStopReasonInput[]) =>
      Promise.allSettled(reasons.map((reason) => createStopReason(organisationId, reason))),
    onSuccess,
  });
}

export function useDeleteStopReason(organisationId: string) {
  const onSuccess = useInvalidateActivity(organisationId);

  return useMutation({
    mutationFn: (reasonId: string) => deleteStopReason(organisationId, reasonId),
    onSuccess,
  });
}
