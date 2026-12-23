import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { SaveOptionInput } from '@vizibble/shared/lists';

import { activityQueries } from '@/app/pages/activity/shared/queries';
import { contextQueries, jobCardQueries } from '@/app/pages/job-cards/shared/queries';
import { createOption, deleteOption, updateOption } from '@/app/pages/production-setup/shared/api';
import { listQueries } from '@/app/pages/production-setup/shared/queries';

export function useFetchPickLists(organisationId: string) {
  return useQuery(listQueries.list(organisationId));
}

export function useListMutations(organisationId: string) {
  const queryClient = useQueryClient();

  // Renaming an entry also renames it in job cards and reports.
  const invalidate = () =>
    Promise.all(
      [listQueries, jobCardQueries, contextQueries, activityQueries].map((queries) =>
        queryClient.invalidateQueries({ queryKey: queries.all(organisationId) }),
      ),
    );

  return {
    save: useMutation({
      mutationFn: ({
        parameterId,
        optionId,
        values,
      }: {
        parameterId: string;
        optionId?: string;
        values: SaveOptionInput;
      }) =>
        optionId
          ? updateOption(organisationId, optionId, values)
          : createOption(organisationId, { ...values, parameter_id: parameterId }),
      onSuccess: invalidate,
    }),
    remove: useMutation({
      mutationFn: (optionId: string) => deleteOption(organisationId, optionId),
      onSuccess: invalidate,
    }),
  };
}
