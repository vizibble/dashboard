import type { Location } from '@/app/pages/locations/shared/types';

const LOCATION_TYPES = {
  area: {
    label: 'Area',
    hint: 'Can contain sub-locations',
  },
  spot: {
    label: 'Spot',
    hint: 'Where machines are installed',
  },
} as const;

/** An area when the location can have sub-locations, otherwise a spot. */
export function getLocationType(location: Pick<Location, 'can_have_children'>) {
  return location.can_have_children ? LOCATION_TYPES.area : LOCATION_TYPES.spot;
}
