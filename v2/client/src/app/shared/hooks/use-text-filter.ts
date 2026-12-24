import { useMemo, useState } from 'react';

type TextFilterOptions = {
  /** Only filter once the list has at least this many items; below it, search is hidden. */
  minItems?: number;
};

/**
 * Case-insensitive "contains" filter for a list.
 * `getText` must be stable (defined outside the component or memoised).
 */
export function useTextFilter<T>(
  items: T[],
  getText: (item: T) => (string | null | undefined)[],
  { minItems = 0 }: TextFilterOptions = {},
) {
  const [query, setQuery] = useState('');

  const isSearchable = items.length >= minItems;

  const trimmedQuery = query.trim();

  const filtered = useMemo(() => {
    const needle = trimmedQuery.toLowerCase();

    if (!isSearchable || !needle) {
      return items;
    }

    return items.filter((item) => getText(item).some((text) => text?.toLowerCase().includes(needle)));
  }, [items, getText, trimmedQuery, isSearchable]);

  return {
    query,
    setQuery,
    trimmedQuery,
    clear: () => setQuery(''),
    filtered,
    isSearchable,
  };
}
