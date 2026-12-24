import { useMutation, useQueryClient } from '@tanstack/react-query';

import { removeLogo, updateSettings } from '@/app/pages/settings/shared/api';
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

/** Uploading or removing the logo deletes the old file, so cached settings must be read again. */
export function useLogoMutations(organisationId: string) {
  const queryClient = useQueryClient();

  const reload = () =>
    queryClient.invalidateQueries({ queryKey: settingsQueries.detail(organisationId).queryKey });

  const remove = useMutation({ mutationFn: () => removeLogo(organisationId), onSuccess: reload });

  return { reload, remove: remove.mutateAsync };
}
