import { PencilSimpleIcon, TrashIcon } from '@phosphor-icons/react';

import { useDeviceActions } from '@/app/pages/devices/shared/hooks/use-device-actions';
import { useDeviceStatus } from '@/app/pages/devices/shared/hooks/use-device-queries';
import { connectivity } from '@/app/pages/devices/shared/lib/connectivity';
import type { Device } from '@/app/pages/devices/shared/types';
import { Indicator, PageHeader, type PageMenuItem } from '@/app/shared/components/layout/page-header';
import { Button } from '@/app/shared/components/ui/button';

export function DeviceDetails({ device }: { device: Device }) {
  const { openEdit, openDelete, can } = useDeviceActions();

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
      back={{ to: '/devices', label: 'Machines' }}
      title={device.name}
      description={device.template_name}
      status={<Indicator tone={tone}>{label}</Indicator>}
      menu={menu}
      actions={
        can.update && (
          <Button size="sm" onClick={() => openEdit(device.id)}>
            <PencilSimpleIcon /> Edit
          </Button>
        )
      }
    />
  );
}
