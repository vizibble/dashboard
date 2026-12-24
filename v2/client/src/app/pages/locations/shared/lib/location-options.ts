import { getLocationPathLabel } from '@/app/pages/locations/shared/lib/get-location-path';
import { getLocationType } from '@/app/pages/locations/shared/lib/location-type';
import type { Location } from '@/app/pages/locations/shared/types';

type LocationOption = { id: string; label: string; location: Location };

/**
 * Locations labelled with their full path (and type), sorted alphabetically.
 * `spotsOnly` drops locations that can have children.
 */
export function toLocationOptions(
  locations: Location[],
  locationsById: Map<string, Location>,
  { spotsOnly = false, showType = true } = {},
): LocationOption[] {
  return locations
    .filter((location) => !spotsOnly || !location.can_have_children)
    .map((location) => {
      const path = getLocationPathLabel(location, locationsById);

      return {
        id: location.id,
        label: showType ? `${path} · ${getLocationType(location).label}` : path,
        location,
      };
    })
    .sort((a, b) => a.label.localeCompare(b.label));
}
