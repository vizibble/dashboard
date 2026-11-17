import { queryOptions } from '@tanstack/react-query';

import { getSettings } from '@/app/pages/settings/shared/api';

/** Query definitions for organisation settings. Keys: ['settings', organisationId, scope]. */
export const settingsQueries = {
  all: (organisationId: string) => ['settings', organisationId] as const,
  detail: (organisationId: string) =>
    queryOptions({
      queryKey: [...settingsQueries.all(organisationId), 'detail'] as const,
      queryFn: ({ signal }) => getSettings(organisationId, signal),
      staleTime: 5 * 60_000,
    }),
};
