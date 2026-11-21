import { useQuery } from '@tanstack/react-query';

import { integrationQueries } from '@/app/pages/integrations/shared/queries';

const LINK_POLL_INTERVAL_MS = 4000;

/** Loads integrations for the signed-in user and polls while WhatsApp linking is in progress. */
export function useIntegrations(pollWhileLinking: boolean) {
  return useQuery({
    ...integrationQueries.overview(),
    refetchInterval: pollWhileLinking ? LINK_POLL_INTERVAL_MS : false,
  });
}
