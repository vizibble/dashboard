import { CaretRightIcon, PlusIcon } from '@phosphor-icons/react';
import { useMemo } from 'react';
import { Link } from 'react-router-dom';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';

import { useLocationActions } from '@/app/pages/locations/shared/hooks/use-location-actions';
import { useFetchLocations } from '@/app/pages/locations/shared/hooks/use-location-queries';
import { getLocationType } from '@/app/pages/locations/shared/lib/location-type';
import type { Location } from '@/app/pages/locations/shared/types';
import { SearchInput } from '@/app/shared/components/search-input';
import { EmptySearchResult, EmptyState } from '@/app/shared/components/states/empty-state';
import { Button } from '@/app/shared/components/ui/button';
import { useTextFilter } from '@/app/shared/hooks/use-text-filter';

const SEARCH_THRESHOLD = 6;

const getSearchText = (location: Location) => [location.name];

export function LocationChildrenSection({ parentId }: { parentId: string }) {
  const { organisation } = useOrganisationContext();

  const { data: locations = [] } = useFetchLocations(organisation.id);

  const childrenLocations = useMemo(
    () => locations.filter((item) => item.parent_id === parentId),
    [locations, parentId],
  );

  const { isSearchable, query, setQuery, filtered, trimmedQuery, clear } = useTextFilter(
    childrenLocations,
    getSearchText,
    { minItems: SEARCH_THRESHOLD },
  );

  return (
    <section aria-labelledby="sub-locations-heading" className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 id="sub-locations-heading" className="text-foreground text-sm font-semibold tracking-tight">
          Sub-locations
        </h2>

        {isSearchable && (
          <SearchInput
            size="compact"
            containerClassName="w-full flex-none sm:w-64"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onClear={clear}
            placeholder="Filter sub-locations"
            aria-label="Filter sub-locations"
          />
        )}
      </div>

      {getContent()}
    </section>
  );

  function getContent() {
    if (childrenLocations.length === 0) {
      return <NoSubLocations parentId={parentId} />;
    }

    if (filtered.length === 0) {
      return <EmptySearchResult query={trimmedQuery} onClear={clear} />;
    }

    return <SubLocationList locations={filtered} />;
  }
}

function NoSubLocations({ parentId }: { parentId: string }) {
  const { openCreate, can } = useLocationActions();

  return (
    <EmptyState
      title="No sub-locations yet"
      description="Add sub-locations to manage devices."
      variant="card"
      action={
        can.create ? (
          <Button size="sm" onClick={() => openCreate(parentId)}>
            <PlusIcon aria-hidden="true" />
            Add sub-location
          </Button>
        ) : undefined
      }
    />
  );
}

function SubLocationList({ locations }: { locations: Location[] }) {
  return (
    <ul className="border-border/70 bg-card divide-border/60 divide-y overflow-hidden rounded-lg border shadow-xs">
      {locations.map((child) => {
        const type = getLocationType(child);

        return (
          <li key={child.id}>
            <Link
              to={`/locations/${child.id}`}
              className="hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:ring-ring group flex w-full items-center justify-between gap-4 px-4 py-3 text-left transition-colors focus-visible:ring-2 focus-visible:outline-none focus-visible:ring-inset"
            >
              <div className="min-w-0">
                <span className="text-foreground block truncate text-sm font-medium">{child.name}</span>
                <span className="text-muted-foreground block truncate text-xs">
                  {type.label} · {type.hint}
                </span>
              </div>

              <CaretRightIcon
                size={15}
                className="text-muted-foreground/70 group-hover:text-muted-foreground shrink-0 transition-colors"
                aria-hidden="true"
              />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
