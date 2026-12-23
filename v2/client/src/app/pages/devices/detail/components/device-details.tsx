import { PencilSimpleIcon, PlusIcon, TrashIcon } from '@phosphor-icons/react';
import { Link } from 'react-router-dom';

import { usePermission } from '@/app/pages/(organisation)/shared/hooks/use-permission';
import { useDeviceActions } from '@/app/pages/devices/shared/hooks/use-device-actions';
import { useDeviceStatus } from '@/app/pages/devices/shared/hooks/use-device-queries';
import { connectivity } from '@/app/pages/devices/shared/lib/connectivity';
import type { Device } from '@/app/pages/devices/shared/types';
import { useLocationLookup } from '@/app/pages/locations/shared/hooks/use-location-queries';
import { Indicator, PageHeader, type PageMenuItem } from '@/app/shared/components/layout/page-header';
import { Button } from '@/app/shared/components/ui/button';

/** Device page header: what it is, where it stands, whether it is online, and what you can do. */
export function DeviceDetails({ device }: { device: Device }) {
  const { openEdit, openDelete, can } = useDeviceActions();

  const canCreateJob = usePermission({ context: ['update'] });

  const { getPathLabel } = useLocationLookup();

  const location = getPathLabel(device.location_id);

  const status = useDeviceStatus(device.id);

  const { tone, label } = connectivity(status?.status);

  const menu: PageMenuItem[] = [];

  if (can.delete) {
    menu.push({
      label: 'Delete',
      icon: TrashIcon,
      destructive: true,
      onSelect: () => openDelete(device.id),
    });
  }

  return (
    <PageHeader
      back={{ to: '/devices', label: 'Devices' }}
      title={device.name}
      description={location ? `${device.template_name} in ${location}` : device.template_name}
      status={<Indicator tone={tone}>{label}</Indicator>}
      menu={menu}
      actions={
        <>
          {can.update && (
            <Button size="sm" variant="outline" onClick={() => openEdit(device.id)}>
              <PencilSimpleIcon /> Edit
            </Button>
          )}
          {canCreateJob && (
            <Button size="sm" asChild>
              <Link to={`/job-cards?deviceId=${encodeURIComponent(device.id)}`}>
                <PlusIcon /> Create job
              </Link>
            </Button>
          )}
        </>
      }
    />
  );
}
