import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { useFetchSettings } from '@/app/pages/settings/shared/hooks/use-settings-queries';

/** The organisation's timezone. Reports always use it; they have no timezone of their own. */
export function useReportTimezone() {
  const { organisation } = useOrganisationContext();

  const { data: settings } = useFetchSettings(organisation.id);

  return settings?.timezone ?? 'UTC';
}
