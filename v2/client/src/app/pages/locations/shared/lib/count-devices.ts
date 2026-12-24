import type { LocationTreeNode } from '@/app/pages/locations/shared/lib/build-location-tree';
import { pluralise } from '@/app/shared/utils/pluralise';

export type DeviceCount = { total: number; offline: number };

/** "4 devices, 1 offline", or nothing when there are none or they haven't loaded. */
export function deviceCountLabel(count: DeviceCount | undefined) {
  if (!count) {
    return undefined;
  }
  const total = pluralise(count.total, 'device');

  return count.offline > 0 ? `${total}, ${count.offline} offline` : total;
}

/** Devices in each location, including everything below it. */
export function countDevices(
  tree: LocationTreeNode[],
  devices: { id: string; location_id: string }[],
  offlineIds: ReadonlySet<string>,
) {
  const counts = new Map<string, DeviceCount>();

  const add = (locationId: string, { total, offline }: DeviceCount) => {
    const current = counts.get(locationId) ?? { total: 0, offline: 0 };

    counts.set(locationId, { total: current.total + total, offline: current.offline + offline });
  };

  for (const device of devices) {
    add(device.location_id, { total: 1, offline: offlineIds.has(device.id) ? 1 : 0 });
  }

  const rollUp = ({ location, children }: LocationTreeNode) => {
    for (const child of children) {
      rollUp(child);
      const count = counts.get(child.location.id);

      if (count) {
        add(location.id, count);
      }
    }
  };

  tree.forEach(rollUp);

  return counts;
}
