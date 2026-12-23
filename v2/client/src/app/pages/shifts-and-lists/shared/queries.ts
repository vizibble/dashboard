import { getPickLists } from '@/app/pages/shifts-and-lists/shared/api';
import { queryOptions } from '@tanstack/react-query';

export const listQueries = {
  all: (organisationId: string) => ['lists', organisationId] as const,
  list: (organisationId: string) =>
    queryOptions({
      queryKey: listQueries.all(organisationId),
      queryFn: ({ signal }) => getPickLists(organisationId, signal),
    }),
};
