import { zodResolver } from '@hookform/resolvers/zod';
import {
  organisationSettingsFieldsSchema,
  type OrganisationSettings,
  type OrganisationSettingsFields,
} from '@vizibble/shared/organisation';
import { useForm } from 'react-hook-form';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { useUpdateSettings } from '@/app/pages/settings/shared/hooks/use-settings-mutations';
import { changedSettings, toFormValues } from '@/app/pages/shifts-and-lists/shared/lib/working-day-form';
import { toast } from '@/app/shared/hooks/use-toast';
import { getErrorMessage } from '@/app/shared/utils/api/error-message';

/** The working day form, seeded from the saved settings. Saving sends only changed settings. */
export function useWorkingDayForm(settings: OrganisationSettings) {
  const { organisation } = useOrganisationContext();

  const { mutateAsync: update, isPending: isSaving } = useUpdateSettings(organisation.id);

  const form = useForm<OrganisationSettingsFields>({
    resolver: zodResolver(organisationSettingsFieldsSchema),
    defaultValues: toFormValues(settings),
  });

  const onSubmit = async (values: OrganisationSettingsFields) => {
    try {
      const saved = await update(changedSettings(values, toFormValues(settings)));

      form.reset(toFormValues(saved));
      toast({ variant: 'success', title: 'Working day saved' });
    } catch (cause: unknown) {
      form.setError('root', { message: getErrorMessage(cause, "Couldn't save the working day.") });
    }
  };

  return {
    form,
    canEdit: settings.can_edit,
    isSaving,
    onSubmit: form.handleSubmit(onSubmit),
  };
}
