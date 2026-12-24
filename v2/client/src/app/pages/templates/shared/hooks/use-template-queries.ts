import { skipToken, useQuery } from '@tanstack/react-query';

import { templateQueries } from '@/app/pages/templates/shared/queries';

export function useFetchTemplates(organisationId: string) {
  return useQuery(templateQueries.list(organisationId));
}

export function useFetchTemplate(organisationId: string, templateId: string | undefined) {
  const options = templateQueries.detail(organisationId, templateId ?? '');

  return useQuery({ ...options, queryFn: templateId ? options.queryFn : skipToken });
}

export function useFetchParameters(organisationId: string) {
  return useQuery(templateQueries.catalogue(organisationId));
}
