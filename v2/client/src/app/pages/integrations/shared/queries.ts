import { queryOptions } from '@tanstack/react-query';

import { getIntegrations } from '@/app/pages/integrations/shared/api';

/** Provides user-scoped integration query keys and options. */
export const integrationQueries = {
  all: () => ['integrations'] as const,
  overview: () =>
    queryOptions({
      queryKey: [...integrationQueries.all(), 'overview'] as const,
      queryFn: ({ signal }) => getIntegrations(signal),
    }),
};
