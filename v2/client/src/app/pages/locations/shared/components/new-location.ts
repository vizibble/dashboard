import type { Creatable } from '@/app/pages/(organisation)/shared/types';
import {
  LocationCreateDialog,
  SpotCreateDialog,
} from '@/app/pages/locations/shared/components/location-create-dialog';

export const NEW_LOCATION: Creatable = {
  noun: 'location',
  permission: { location: ['create'] },
  Dialog: LocationCreateDialog,
};

/** A location that holds devices. */
export const NEW_SPOT: Creatable = { ...NEW_LOCATION, Dialog: SpotCreateDialog };
