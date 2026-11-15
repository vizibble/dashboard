import { KeyIcon, PencilSimpleIcon, TrashIcon } from '@phosphor-icons/react';
import { Link } from 'react-router-dom';

import { useDeviceActions } from '@/app/pages/devices/shared/hooks/use-device-actions';
import type { Device } from '@/app/pages/devices/shared/types';
import { useLocationLookup } from '@/app/pages/locations/shared/hooks/use-location-queries';
import { FormField, FormSection, FormView } from '@/app/shared/components/layout/form-view';
import { PageHeader, type PageMenuItem } from '@/app/shared/components/layout/page-header';
import { Button } from '@/app/shared/components/ui/button';

export function DeviceDetails({ device }: { device: Device }) {
  const { openEdit, openDelete, openRotateKey, can } = useDeviceActions();

  const { getPathLabel } = useLocationLookup();

  const locationPath = getPathLabel(device.location_id);

  const menu: PageMenuItem[] = [];

  if (can.update) {
    menu.push({
      label: 'Generate new key',
      icon: KeyIcon,
      onSelect: () => openRotateKey(device.id),
    });
  }
  if (can.delete) {
    menu.push({
      label: 'Delete',
      icon: TrashIcon,
      destructive: true,
      onSelect: () => openDelete(device.id),
    });
  }

  return (
    <>
      <PageHeader
        back={{ to: '/devices', label: 'Devices' }}
        title={device.name}
        description={device.template_name}
        menu={menu}
        actions={
          can.update && (
            <Button size="sm" onClick={() => openEdit(device.id)}>
              <PencilSimpleIcon /> Edit
            </Button>
          )
        }
      />

      <FormView>
        <FormSection title="Details">
          <FormField label="Template">
            <Link to={`/templates/${device.template_id}`} className="hover:text-primary">
              {device.template_name}
            </Link>
          </FormField>
          <FormField label="Spot">
            {locationPath && (
              <Link to={`/locations/${device.location_id}`} className="hover:text-primary">
                {locationPath}
              </Link>
            )}
          </FormField>
        </FormSection>
      </FormView>
    </>
  );
}
