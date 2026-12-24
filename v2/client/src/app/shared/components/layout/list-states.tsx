import type * as React from 'react';

import { ListMessage, ListNoMatch } from '@/app/shared/components/layout/list-view';
import { EmptyState } from '@/app/shared/components/states/empty-state';
import { ErrorState } from '@/app/shared/components/states/error-state';

type ListStatesProps = {
  /** Plural, lowercase: "devices". Used in the error message. */
  noun: string;
  isLoading: boolean;
  isError: boolean;
  isFetching: boolean;
  onRetry: () => void;
  /** Shown while loading. */
  skeleton: React.ReactNode;
  /** Items before search. */
  total: number;
  /** Items after search. */
  shown: number;
  query: string;
  onClearQuery: () => void;
  empty: { title: string; description?: string; action?: React.ReactNode };
  /** The list, shown when there is something to show. */
  children: React.ReactNode;
};

/** The loading, error, empty and no-match states every list page shares. */
export function ListStates({
  noun,
  isLoading,
  isError,
  isFetching,
  onRetry,
  skeleton,
  total,
  shown,
  query,
  onClearQuery,
  empty,
  children,
}: ListStatesProps) {
  if (isLoading) {
    return skeleton;
  }

  if (isError) {
    return (
      <ListMessage>
        <ErrorState
          title={`Couldn't load ${noun}`}
          message={`Couldn't load your ${noun}. Check your connection and try again.`}
          onRetry={onRetry}
          isRetrying={isFetching}
        />
      </ListMessage>
    );
  }

  if (total === 0) {
    return (
      <ListMessage>
        <EmptyState title={empty.title} description={empty.description} action={empty.action} />
      </ListMessage>
    );
  }

  if (shown === 0) {
    return <ListNoMatch query={query} onClear={onClearQuery} />;
  }

  return children;
}
