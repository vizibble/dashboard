import { useMemo } from 'react';

import { getDeviceSpotOptions, type DeviceSpotOption } from '@/app/pages/devices/shared/lib/device-spots';
import type { Location } from '@/app/pages/locations/shared/types';

/** Spots a device can be placed in, labelled with their full path. Recomputed only when locations change. */
export function useDeviceSpotOptions(locations: Location[]): DeviceSpotOption[] {
  return useMemo(() => getDeviceSpotOptions(locations), [locations]);
}
