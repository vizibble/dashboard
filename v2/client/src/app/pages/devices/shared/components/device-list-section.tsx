import { CaretRightIcon, PlusIcon } from '@phosphor-icons/react';
import { useCallback } from 'react';
import { Link } from 'react-router-dom';

import type { Device } from '@/app/pages/devices/shared/types';
import { SearchInput } from '@/app/shared/components/search-input';
import { EmptySearchResult, EmptyState } from '@/app/shared/components/states/empty-state';
import { ErrorState } from '@/app/shared/components/states/error-state';
import { Button } from '@/app/shared/components/ui/button';
import { Spinner } from '@/app/shared/components/ui/spinner';
import { useTextFilter } from '@/app/shared/hooks/use-text-filter';

const SEARCH_THRESHOLD = 6;

interface DeviceListSectionProps {
  devices: Device[];
  isPending: boolean;
  isError: boolean;
  isFetching: boolean;
  onRetry: () => void;
  /** Secondary line under each device name, e.g. its template or spot. Must be stable. */
  getSubtitle: (device: Device) => string | undefined;
  empty: { title: string; description: string };
  /** Where "Add device" goes; omit to hide the button. */
  createHref?: string;
}

/** Linked, filterable list of devices for a detail page (a spot, a template). */
export function DeviceListSection({
  devices,
  isPending,
  isError,
  isFetching,
  onRetry,
  getSubtitle,
  empty,
  createHref,
}: DeviceListSectionProps) {
  const getSearchText = useCallback((device: Device) => [device.name, getSubtitle(device)], [getSubtitle]);

  const { isSearchable, query, setQuery, filtered, trimmedQuery, clear } = useTextFilter(
    devices,
    getSearchText,
    { minItems: SEARCH_THRESHOLD },
  );

  return (
    <section aria-labelledby="devices-heading" className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 id="devices-heading" className="text-foreground text-sm font-semibold tracking-tight">
          Devices
        </h2>

        {isSearchable && (
          <SearchInput
            size="compact"
            containerClassName="w-full flex-none sm:w-64"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onClear={clear}
            placeholder="Filter devices"
            aria-label="Filter devices"
          />
        )}
      </div>

      {getContent()}
    </section>
  );

  function getContent() {
    if (isPending) {
      return (
        <div className="border-border/70 bg-card flex min-h-40 items-center justify-center rounded-lg border p-6 shadow-xs">
          <div className="text-muted-foreground flex items-center gap-2.5 text-xs">
            <Spinner className="size-4" />
            <span>Loading devices...</span>
          </div>
        </div>
      );
    }

    if (isError) {
      return (
        <div className="border-border/70 bg-card rounded-lg border p-6 shadow-xs">
          <ErrorState
            title="Unable to load devices"
            message="We couldn't retrieve these devices. Please try again."
            variant="inline"
            onRetry={onRetry}
            isRetrying={isFetching}
          />
        </div>
      );
    }

    if (devices.length === 0) {
      return (
        <EmptyState
          title={empty.title}
          description={empty.description}
          variant="card"
          action={
            createHref ? (
              <Button size="sm" asChild>
                <Link to={createHref}>
                  <PlusIcon aria-hidden="true" />
                  Add device
                </Link>
              </Button>
            ) : undefined
          }
        />
      );
    }

    if (filtered.length === 0) {
      return <EmptySearchResult query={trimmedQuery} onClear={clear} />;
    }

    return (
      <ul className="border-border/70 bg-card divide-border/60 divide-y overflow-hidden rounded-lg border shadow-xs">
        {filtered.map((device) => {
          const subtitle = getSubtitle(device);

          return (
            <li key={device.id}>
              <Link
                to={`/devices/${device.id}`}
                className="hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:ring-ring group flex items-center justify-between gap-4 px-4 py-3 transition-colors focus-visible:ring-2 focus-visible:outline-none focus-visible:ring-inset"
              >
                <div className="min-w-0">
                  <span className="text-foreground block truncate text-sm font-medium">{device.name}</span>
                  {subtitle && (
                    <span className="text-muted-foreground block truncate text-xs">{subtitle}</span>
                  )}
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
}
