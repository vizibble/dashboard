import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { SaveOptionInput } from '@vizibble/shared/lists';

import { activityQueries } from '@/app/pages/activity/shared/queries';
import { contextQueries, jobCardQueries } from '@/app/pages/job-cards/shared/queries';
import { createOption, deleteOption, updateOption } from '@/app/pages/shifts-and-lists/shared/api';
import { listQueries } from '@/app/pages/shifts-and-lists/shared/queries';

export function useFetchPickLists(organisationId: string) {
  return useQuery(listQueries.list(organisationId));
}

/** The entries of one list, by the key they are picked for. */
export function useListOptions(organisationId: string, key: string) {
  return useFetchPickLists(organisationId).data?.find((list) => list.key === key)?.options ?? [];
}

export function useListMutations(organisationId: string) {
  const queryClient = useQueryClient();

  // Renaming an entry also renames it in job cards, stops and reports.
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
    addMany: useMutation({
      mutationFn: ({ parameterId, names }: { parameterId: string; names: string[] }) =>
        Promise.all(names.map((name) => createOption(organisationId, { name, parameter_id: parameterId }))),
      // Also after a failure: some of them may have been added.
      onSettled: invalidate,
    }),
    remove: useMutation({
      mutationFn: (optionId: string) => deleteOption(organisationId, optionId),
      onSuccess: invalidate,
    }),
  };
}
