import { useQuery } from '@tanstack/react-query';

import { settingsQueries } from '@/app/pages/settings/shared/queries';

export function useFetchSettings(organisationId: string) {
  const query = useQuery(settingsQueries.detail(organisationId));

  return query;
}
