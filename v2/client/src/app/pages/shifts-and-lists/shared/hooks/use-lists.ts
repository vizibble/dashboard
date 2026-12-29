import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { SaveOptionInput } from '@vizibble/shared/lists';

import { usePermissions } from '@/app/pages/(organisation)/shared/hooks/use-permission';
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

/** The list picked from for a key, when this person may add entries to it. */
export function useAddableList(organisationId: string, key: string) {
  const { can } = usePermissions();

  const list = useFetchPickLists(organisationId).data?.find((entry) => entry.key === key);

  return can({ list: ['update'] }) ? list : undefined;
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
    remove: useMutation({
      mutationFn: (optionId: string) => deleteOption(organisationId, optionId),
      onSuccess: invalidate,
    }),
  };
}
