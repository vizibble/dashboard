import { PlusIcon } from '@phosphor-icons/react';
import { useMemo } from 'react';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { useLocationActions } from '@/app/pages/locations/shared/hooks/use-location-actions';
import { useFetchLocations } from '@/app/pages/locations/shared/hooks/use-location-queries';
import { getLocationType } from '@/app/pages/locations/shared/lib/location-type';
import { LinkListSection } from '@/app/shared/components/layout/link-list-section';
import { Button } from '@/app/shared/components/ui/button';

export function LocationChildrenSection({ parentId }: { parentId: string }) {
  const { organisation } = useOrganisationContext();

  const { data: locations = [] } = useFetchLocations(organisation.id);

  const { openCreate, can } = useLocationActions();

  const items = useMemo(
    () =>
      locations
        .filter((item) => item.parent_id === parentId)
        .map((child) => {
          const type = getLocationType(child);

          return {
            id: child.id,
            to: `/locations/${child.id}`,
            name: child.name,
            subtitle: `${type.label} · ${type.hint}`,
          };
        }),
    [locations, parentId],
  );

  return (
    <LinkListSection
      title="Sub-locations"
      items={items}
      empty={{
        title: 'No sub-locations yet',
        description: 'Add sub-locations to manage machines.',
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
