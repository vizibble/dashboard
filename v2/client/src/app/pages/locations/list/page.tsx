import { PlusIcon } from '@phosphor-icons/react';
import { useMemo, useState } from 'react';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { LocationTree } from '@/app/pages/locations/list/components/location-tree';
import { LocationDialogs } from '@/app/pages/locations/shared/components/location-dialogs';
import { useLocationActions } from '@/app/pages/locations/shared/hooks/use-location-actions';
import { useFetchLocations } from '@/app/pages/locations/shared/hooks/use-location-queries';
import {
  buildLocationTree,
  countLocationTree,
  filterLocationTree,
} from '@/app/pages/locations/shared/lib/build-location-tree';

import { ListStates } from '@/app/shared/components/layout/list-states';
import { ListView } from '@/app/shared/components/layout/list-view';
import { PageContainer } from '@/app/shared/components/layout/page-container';
import { PageHeader } from '@/app/shared/components/layout/page-header';
import { TreeSkeleton } from '@/app/shared/components/states/table-skeleton';
import { Button } from '@/app/shared/components/ui/button';

export function LocationsTreePage() {
  const { organisation } = useOrganisationContext();

  const { openCreate, can } = useLocationActions();

  const {
    data: locations = [],
    isLoading,
    isFetching,
    isError,
    refetch,
  } = useFetchLocations(organisation.id);

  const [search, setSearch] = useState('');

  const tree = useMemo(() => buildLocationTree(locations), [locations]);

  const visibleTree = useMemo(() => filterLocationTree(tree, search), [tree, search]);

  const isSearching = search.trim().length > 0;

  return (
    <PageContainer>
      <PageHeader
        title="Locations"
        description="Sites, buildings and areas where your machines are installed."
        actions={
          can.create && (
            <Button size="sm" onClick={() => openCreate()}>
              <PlusIcon /> Add location
            </Button>
          )
        }
      />
      <ListView
        search={{ value: search, onChange: setSearch, placeholder: 'Search locations…' }}
        count={{
          shown: isSearching ? countLocationTree(visibleTree) : locations.length,
          total: locations.length,
        }}
        isRefetching={!isLoading && isFetching}
      >
        <ListStates
          noun="locations"
          isLoading={isLoading}
          isError={isError}
          isFetching={isFetching}
          onRetry={() => void refetch()}
          skeleton={<TreeSkeleton />}
          total={locations.length}
          shown={visibleTree.length}
          query={search}
          onClearQuery={() => setSearch('')}
          empty={{
            title: 'No locations yet',
            description: 'Create your first location.',
            action: can.create && (
              <Button onClick={() => openCreate()}>
                <PlusIcon aria-hidden="true" />
                Add location
              </Button>
            ),
          }}
        >
          <LocationTree nodes={visibleTree} forceExpanded={isSearching} />
        </ListStates>
      </ListView>
      <LocationDialogs />
    </PageContainer>
  );
}
