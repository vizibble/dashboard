import { skipToken, useQuery } from '@tanstack/react-query';

import { fetchAlerts } from './api';

export function useAlerts(organisationId: string | undefined) {
  return useQuery({
    queryKey: ['alerts', organisationId],
    queryFn: organisationId ? ({ signal }) => fetchAlerts(organisationId, signal) : skipToken,
    refetchInterval: 60_000,
  });
}
