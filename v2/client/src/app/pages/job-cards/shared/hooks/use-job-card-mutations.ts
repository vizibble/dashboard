import { useMutation, useQueryClient } from '@tanstack/react-query';

import { activityQueries } from '@/app/pages/activity/shared/queries';
import {
  addReject,
  createJobCard,
  deleteJobCard,
  deleteReject,
  updateJobCard,
} from '@/app/pages/job-cards/shared/api';
import { contextQueries, jobCardQueries } from '@/app/pages/job-cards/shared/queries';
import type { CreateJobCardInput, CreateRejectInput, UpdateJobCardInput } from '@vizibble/shared/job-cards';

export function useJobCardMutations(organisationId: string) {
  const queryClient = useQueryClient();

  // A card's values are the device's context, which OEE reads, so all three are refreshed.
  const invalidate = () =>
    Promise.all(
      [jobCardQueries, contextQueries, activityQueries].map((queries) =>
        queryClient.invalidateQueries({ queryKey: queries.all(organisationId) }),
      ),
    );

  return {
    create: useMutation({
      mutationFn: (values: CreateJobCardInput) => createJobCard(organisationId, values),
      onSuccess: invalidate,
    }),
    update: useMutation({
      mutationFn: ({ id, values }: { id: string; values: UpdateJobCardInput }) =>
        updateJobCard(organisationId, id, values),
      onSuccess: invalidate,
    }),
    addReject: useMutation({
      mutationFn: ({ id, values }: { id: string; values: CreateRejectInput }) =>
        addReject(organisationId, id, values),
      onSuccess: invalidate,
    }),
    removeReject: useMutation({
      mutationFn: ({ id, rejectId }: { id: string; rejectId: string }) =>
        deleteReject(organisationId, id, rejectId),
      onSuccess: invalidate,
    }),
    remove: useMutation({
      mutationFn: (id: string) => deleteJobCard(organisationId, id),
      onSuccess: invalidate,
    }),
  };
}
