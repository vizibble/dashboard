import { useMutation, useQueryClient } from '@tanstack/react-query';

import { updateSettings } from '@/app/pages/settings/shared/api';
import { settingsQueries } from '@/app/pages/settings/shared/queries';
import type { UpdateOrganisationSettingsInput } from '@vizibble/shared/organisation';

export function useUpdateSettings(organisationId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (values: UpdateOrganisationSettingsInput) => updateSettings(organisationId, values),
    onSuccess: (settings) =>
      queryClient.setQueryData(settingsQueries.detail(organisationId).queryKey, settings),
  });
}
