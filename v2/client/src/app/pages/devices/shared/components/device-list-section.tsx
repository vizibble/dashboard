import { PlusIcon } from '@phosphor-icons/react';
import { useMemo } from 'react';

import type { Device } from '@/app/pages/devices/shared/types';
import { LinkListSection } from '@/app/shared/components/layout/link-list-section';
import { Button } from '@/app/shared/components/ui/button';

type DeviceListSectionProps = {
  devices: Device[];
  isPending: boolean;
  isError: boolean;
  isFetching: boolean;
  onRetry: () => void;
  /** Secondary line under each device name, e.g. its template or spot. */
  getSubtitle: (device: Device) => string | undefined;
  empty: { title: string; description: string };
  /** Opens the add-device dialog; omit to hide the button. */
  onCreate?: () => void;
};

/** Linked, filterable list of devices for a detail page (a spot, a template). */
export function DeviceListSection({
  devices,
  isPending,
  isError,
  isFetching,
  onRetry,
  getSubtitle,
  empty,
  onCreate,
}: DeviceListSectionProps) {
  const items = useMemo(
    () =>
      devices.map((device) => ({
        id: device.id,
        to: `/devices/${device.id}`,
        name: device.name,
        subtitle: getSubtitle(device),
      })),
    [devices, getSubtitle],
  );

  return (
    <LinkListSection
      title="Machines"
      items={items}
      isPending={isPending}
      isError={isError}
      isFetching={isFetching}
      onRetry={onRetry}
      empty={{
        ...empty,
        action: onCreate && (
          <Button size="sm" onClick={onCreate}>
            <PlusIcon aria-hidden="true" />
            Add machine
          </Button>
        ),
      }}
    />
  );
}
