import { PlusIcon } from '@phosphor-icons/react';
import { useMemo } from 'react';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { useDeviceCounts } from '@/app/pages/locations/shared/hooks/use-device-counts';
import { useLocationActions } from '@/app/pages/locations/shared/hooks/use-location-actions';
import { useFetchLocations } from '@/app/pages/locations/shared/hooks/use-location-queries';
import { deviceCountLabel } from '@/app/pages/locations/shared/lib/count-devices';
import { LinkListSection } from '@/app/shared/components/layout/link-list-section';
import { Button } from '@/app/shared/components/ui/button';

export function LocationChildrenSection({ parentId }: { parentId: string }) {
  const { organisation } = useOrganisationContext();

  const { data: locations = [] } = useFetchLocations(organisation.id);

  const counts = useDeviceCounts();

  const { openCreate, can } = useLocationActions();

  const items = useMemo(
    () =>
      locations
        .filter((item) => item.parent_id === parentId)
        .map((child) => ({
          id: child.id,
          to: `/locations/${child.id}`,
          name: child.name,
          subtitle: deviceCountLabel(counts.get(child.id)),
        })),
    [locations, parentId, counts],
  );

  return (
    <LinkListSection
      title="Sub-locations"
      items={items}
      empty={{
        title: 'No sub-locations yet',
        action: can.create && (
          <Button size="sm" onClick={() => openCreate(parentId)}>
            <PlusIcon aria-hidden="true" />
            Add sub-location
          </Button>
        ),
      }}
    />
  );
}
