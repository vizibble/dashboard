import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { useDeviceActions } from '@/app/pages/devices/shared/hooks/use-device-actions';
import { LocationChildrenSection } from '@/app/pages/locations/detail/components/location-children-card';
import { LocationDevicesSection } from '@/app/pages/locations/detail/components/location-devices-section';
import { useLocationActions } from '@/app/pages/locations/shared/hooks/use-location-actions';
import { useFetchLocations } from '@/app/pages/locations/shared/hooks/use-location-queries';
import type { Location } from '@/app/pages/locations/shared/types';
import { PageHeader, type PageMenuItem } from '@/app/shared/components/layout/page-header';
import { Button } from '@/app/shared/components/ui/button';
import { PencilSimpleIcon, PlusIcon, TrashIcon } from '@phosphor-icons/react';
import { Link } from 'react-router-dom';

export function LocationDetails({ location }: { location: Location }) {
  const { openCreate, openRename, openDelete, can } = useLocationActions();

  const { can: canDevice } = useDeviceActions();

  const { organisation } = useOrganisationContext();

  const { data: locations = [] } = useFetchLocations(organisation.id);

  const parent = location.parent_id ? locations.find((item) => item.id === location.parent_id) : undefined;

  const menu: PageMenuItem[] = [];

  if (can.update) {
    menu.push({
      label: 'Rename',
      icon: PencilSimpleIcon,
      onSelect: () => openRename(location.id),
    });
  }
  if (can.delete) {
    menu.push({
      label: 'Delete',
      icon: TrashIcon,
      destructive: true,
      onSelect: () => openDelete(location.id),
    });
  }

  function getHeaderAction() {
    if (location.can_have_children) {
      return (
        can.create && (
          <Button size="sm" onClick={() => openCreate(location.id)}>
            <PlusIcon /> Add sub-location
          </Button>
        )
      );
    }

    return (
      canDevice.create && (
        <Button size="sm" asChild>
          <Link to={`/devices?action=create&id=${encodeURIComponent(location.id)}`}>
            <PlusIcon /> Add device
          </Link>
        </Button>
      )
    );
  }

  return (
    <>
      <PageHeader
        back={
          parent
            ? { to: `/locations/${parent.id}`, label: parent.name }
            : { to: '/locations', label: 'Locations' }
        }
        title={location.name}
        menu={menu}
        actions={getHeaderAction()}
      />

      {location.can_have_children ? (
        <LocationChildrenSection parentId={location.id} />
      ) : (
        <LocationDevicesSection locationId={location.id} />
      )}
    </>
  );
}
