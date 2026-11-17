import { getLocationPathLabel } from '@/app/pages/locations/shared/lib/get-location-path';
import { getLocationType } from '@/app/pages/locations/shared/lib/location-type';
import type { Location } from '@/app/pages/locations/shared/types';

type LocationOption = { id: string; label: string; location: Location };

/** Locations labelled with their full path and type, sorted alphabetically. */
export function toLocationOptions(
  locations: Location[],
  locationsById: Map<string, Location>,
): LocationOption[] {
  return locations
    .map((location) => ({
      id: location.id,
      label: `${getLocationPathLabel(location, locationsById)} · ${getLocationType(location).label}`,
      location,
    }))
    .sort((a, b) => a.label.localeCompare(b.label));
}
