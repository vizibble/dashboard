import { skipToken, useQuery } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { getLocationPathLabel } from '@/app/pages/locations/shared/lib/get-location-path';

import { locationQueries } from '@/app/pages/locations/shared/queries';

export function useFetchLocations(organisationId: string) {
  const query = useQuery(locationQueries.list(organisationId));

  return query;
}

export function useFetchLocation(organisationId: string, locationId: string | undefined) {
  const options = locationQueries.detail(organisationId, locationId ?? '');

  const query = useQuery({ ...options, queryFn: locationId ? options.queryFn : skipToken });

  return query;
}

/** Look up cached locations by id, and their full "Plant / Building / Spot" path. */
export function useLocationLookup() {
  const { organisation } = useOrganisationContext();

  const { data: locations = [] } = useFetchLocations(organisation.id);

  const locationsById = useMemo(() => new Map(locations.map((item) => [item.id, item])), [locations]);

  const getPathLabel = useCallback(
    (locationId: string) => {
      const location = locationsById.get(locationId);

      return location ? getLocationPathLabel(location, locationsById) : undefined;
    },
    [locationsById],
  );

  return { locationsById, getPathLabel };
}
