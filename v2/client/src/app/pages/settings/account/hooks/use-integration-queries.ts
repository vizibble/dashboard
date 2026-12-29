import { useQuery } from '@tanstack/react-query';

import { integrationQueries } from '@/app/pages/settings/account/queries';

const LINK_POLL_INTERVAL_MS = 4000;

/** Loads integrations for the signed-in user and polls while something is being connected. */
export function useIntegrations(polling = false) {
  return useQuery({
    ...integrationQueries.overview(),
    refetchInterval: polling ? LINK_POLL_INTERVAL_MS : false,
  });
}
