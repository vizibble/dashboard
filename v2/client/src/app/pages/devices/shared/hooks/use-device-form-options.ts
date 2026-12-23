import { useMemo } from 'react';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { useFetchLocations } from '@/app/pages/locations/shared/hooks/use-location-queries';
import { toLocationOptions } from '@/app/pages/locations/shared/lib/location-options';
import { useFetchTemplates } from '@/app/pages/templates/shared/hooks/use-template-queries';

/** Templates and spots (locations that hold devices) to pick from in the device form. */
export function useDeviceFormOptions() {
  const { organisation } = useOrganisationContext();

  const { data: locations = [] } = useFetchLocations(organisation.id);

  const { data: templates = [] } = useFetchTemplates(organisation.id);

  const spots = useMemo(
    () =>
      toLocationOptions(locations, new Map(locations.map((location) => [location.id, location])), {
        spotsOnly: true,
        showType: false,
      }),
    [locations],
  );

  return { templates, spots };
}
