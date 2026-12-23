import { CaretRightIcon } from '@phosphor-icons/react';
import type * as React from 'react';
import { useId } from 'react';
import { Link } from 'react-router-dom';

import { SearchInput } from '@/app/shared/components/forms/search-input';
import { EmptySearchResult, EmptyState } from '@/app/shared/components/states/empty-state';
import { ErrorState } from '@/app/shared/components/states/error-state';
import { Spinner } from '@/app/shared/components/ui/spinner';
import { useTextFilter } from '@/app/shared/hooks/use-text-filter';

const SEARCH_THRESHOLD = 6;

type LinkListItem = { id: string; to: string; name: string; subtitle?: string };

const getSearchText = (item: LinkListItem) => [item.name, item.subtitle];

type LinkListSectionProps = {
  /** Heading, e.g. "Devices". */
  title: string;
  items: LinkListItem[];
  isPending?: boolean;
  isError?: boolean;
  isFetching?: boolean;
  onRetry?: () => void;
  empty: { title: string; description?: string; action?: React.ReactNode };
};

/** Linked, filterable list for a detail page (devices in a spot, sub-locations in an area). */
export function LinkListSection({
  title,
  items,
  isPending = false,
  isError = false,
  isFetching = false,
  onRetry,
  empty,
}: LinkListSectionProps) {
  const headingId = useId();

  const noun = title.toLowerCase();

  const { isSearchable, query, setQuery, filtered, trimmedQuery, clear } = useTextFilter(
    items,
    getSearchText,
    { minItems: SEARCH_THRESHOLD },
  );

  function getContent() {
    if (isPending) {
      return (
        <div className="surface text-muted-foreground flex min-h-40 items-center justify-center gap-2.5 p-6 text-xs">
          <Spinner className="size-4" />
          <span>Loading {noun}…</span>
        </div>
      );
    }

    if (isError) {
      return (
        <div className="surface p-6">
          <ErrorState
            title={`Couldn't load ${noun}`}
            message="Try again."
            variant="inline"
            onRetry={onRetry}
            isRetrying={isFetching}
          />
        </div>
      );
    }

    if (items.length === 0) {
      return <EmptyState title={empty.title} description={empty.description} action={empty.action} />;
    }

    if (filtered.length === 0) {
      return <EmptySearchResult query={trimmedQuery} onClear={clear} />;
    }

    return (
      <ul className="divide-border/60 surface divide-y overflow-hidden">
        {filtered.map((item) => (
          <li key={item.id}>
            <Link
              to={item.to}
              className="hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:ring-ring group flex items-center justify-between gap-4 px-4 py-3 transition-colors focus-visible:ring-2 focus-visible:outline-none focus-visible:ring-inset"
            >
              <div className="min-w-0">
                <span className="text-foreground block truncate text-sm font-medium">{item.name}</span>
                {item.subtitle && (
                  <span className="text-muted-foreground block truncate text-xs">{item.subtitle}</span>
                )}
              </div>
              <CaretRightIcon
                size={15}
                className="text-muted-foreground/70 group-hover:text-muted-foreground shrink-0 transition-colors"
                aria-hidden="true"
              />
            </Link>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <section aria-labelledby={headingId} className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 id={headingId} className="text-foreground text-sm font-semibold tracking-tight">
          {title}
        </h2>

        {isSearchable && (
          <SearchInput
            size="compact"
            containerClassName="w-full flex-none sm:w-64"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onClear={clear}
            placeholder={`Filter ${noun}`}
            aria-label={`Filter ${noun}`}
          />
        )}
      </div>

      {getContent()}
    </section>
  );
}
