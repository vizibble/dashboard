import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { useFetchSettings } from '@/app/pages/settings/shared/hooks/use-settings-queries';

/** Whether the organisation has working shifts, so shift time ranges can be offered. */
export function useHasShifts() {
  const { organisation } = useOrganisationContext();

  const { data: settings } = useFetchSettings(organisation.id);

  return (settings?.shifts.length ?? 0) > 0;
}
