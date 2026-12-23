import { useQuery } from '@tanstack/react-query';

import { stopReasonQueries } from '@/app/pages/production-setup/shared/queries';

export const useFetchStopReasons = (organisationId: string) =>
  useQuery(stopReasonQueries.list(organisationId));
