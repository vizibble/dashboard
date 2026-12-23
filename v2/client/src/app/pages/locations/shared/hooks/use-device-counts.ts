import { useMemo } from 'react';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { useFetchDevices, useFetchDeviceStatuses } from '@/app/pages/devices/shared/hooks/use-device-queries';
import { useFetchLocations } from '@/app/pages/locations/shared/hooks/use-location-queries';
import { buildLocationTree } from '@/app/pages/locations/shared/lib/build-location-tree';
import { countDevices } from '@/app/pages/locations/shared/lib/count-devices';

/** Devices and offline devices per location id. Empty until loaded. */
export function useDeviceCounts() {
  const { organisation } = useOrganisationContext();

  const { data: locations } = useFetchLocations(organisation.id);

  const { data: devices } = useFetchDevices(organisation.id);

  const { data: statuses } = useFetchDeviceStatuses(organisation.id);

  return useMemo(() => {
    const offline = (statuses?.devices ?? []).filter((device) => device.status === 'offline');

    return countDevices(
      buildLocationTree(locations ?? []),
      devices ?? [],
      new Set(offline.map((device) => device.id)),
    );
  }, [locations, devices, statuses]);
}
