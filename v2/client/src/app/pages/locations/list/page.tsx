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
  type LocationTreeNode,
} from '@/app/pages/locations/shared/lib/build-location-tree';

import { CustomLocationIcon } from '@/app/shared/components/icons/nav-icons';
import { ListMessage, ListNoMatch, ListView } from '@/app/shared/components/layout/list-view';
import { PageContainer } from '@/app/shared/components/layout/page-container';
import { PageHeader } from '@/app/shared/components/layout/page-header';
import { EmptyState } from '@/app/shared/components/states/empty-state';
import { ErrorState } from '@/app/shared/components/states/error-state';
import { TreeSkeleton } from '@/app/shared/components/states/table-skeleton';
import { Button } from '@/app/shared/components/ui/button';

export function LocationsTreePage() {
  const { organisation } = useOrganisationContext();

  const { openCreate, can } = useLocationActions();

  const { data: locations = [], isLoading, isFetching } = useFetchLocations(organisation.id);

  const [search, setSearch] = useState('');

  const tree = useMemo(() => buildLocationTree(locations), [locations]);

  const visibleTree = useMemo(() => filterLocationTree(tree, search), [tree, search]);

  const isSearching = search.trim().length > 0;

  return (
    <PageContainer>
      <PageHeader
        title="Locations"
        description="Organise locations across your factories, buildings, and production sites"
        actions={
          can.create && (
            <Button size="sm" onClick={() => openCreate()}>
              <PlusIcon /> Add location
            </Button>
          )
        }
      />
      <ListView
        search={
          locations.length > 0
            ? { value: search, onChange: setSearch, placeholder: 'Search locations…' }
            : undefined
        }
        count={
          locations.length > 0
            ? {
                shown: isSearching ? countLocationTree(visibleTree) : locations.length,
                total: locations.length,
              }
            : undefined
        }
        isRefetching={!isLoading && isFetching}
      >
        <LocationsContent tree={visibleTree} searchQuery={search} onClearSearch={() => setSearch('')} />
      </ListView>
      <LocationDialogs />
    </PageContainer>
  );
}

interface LocationsContentProps {
  /** The tree after search filtering. */
  tree: LocationTreeNode[];
  searchQuery: string;
  onClearSearch: () => void;
}

function LocationsContent({ tree, searchQuery, onClearSearch }: LocationsContentProps) {
  const { organisation } = useOrganisationContext();

  const { openCreate, can } = useLocationActions();

  const {
    data: locations = [],
    isLoading,
    isError,
    isFetching,
    refetch,
  } = useFetchLocations(organisation.id);

  if (isLoading) {
    return <TreeSkeleton />;
  }

  if (isError) {
    return (
      <ListMessage>
        <ErrorState
          title="Unable to load locations"
          message="We couldn't retrieve your locations. Please verify your connection and try again."
          onRetry={() => void refetch()}
          isRetrying={isFetching}
        />
      </ListMessage>
    );
  }

  if (locations.length === 0) {
    return (
      <ListMessage>
        <EmptyState
          icon={CustomLocationIcon}
          title="No locations yet"
          description="Create your first location."
          action={
            can.create ? (
              <Button onClick={() => openCreate()}>
                <PlusIcon aria-hidden="true" />
                Add location
              </Button>
            ) : undefined
          }
        />
      </ListMessage>
    );
  }

  if (tree.length === 0) {
    return <ListNoMatch query={searchQuery} onClear={onClearSearch} />;
  }

  return <LocationTree nodes={tree} forceExpanded={searchQuery.trim().length > 0} />;
}
