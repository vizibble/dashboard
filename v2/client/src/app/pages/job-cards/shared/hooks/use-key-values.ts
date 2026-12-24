import type { EntryValue, TemplateKey } from '@vizibble/shared/context';
import { useState } from 'react';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { isFilled, keyErrors } from '@/app/pages/job-cards/shared/lib/job-fields';
import { useFetchPickLists } from '@/app/pages/shifts-and-lists/shared/hooks/use-lists';

/** What is typed on a stop or reject form, starting from what the entry already has. */
export function useKeyValues(keys: TemplateKey[], saved: EntryValue[] = []) {
  const { organisation } = useOrganisationContext();

  const { data: lists = [] } = useFetchPickLists(organisation.id);

  const [values, setValues] = useState<Record<string, string>>({});

  const [attempted, setAttempted] = useState(false);

  const before = (key: string) => String(saved.find((value) => value.key === key)?.value ?? '');

  const valueOf = (key: string) => values[key] ?? before(key);

  const errors = keyErrors(keys, lists, valueOf);

  return {
    fields: {
      keys,
      valueOf,
      onChange: (key: string, value: string) => setValues((current) => ({ ...current, [key]: value })),
      errors: attempted ? errors : {},
    },
    /** Whether it can be saved; from the first try on, what is missing is shown. */
    check: () => {
      setAttempted(true);

      return Object.keys(errors).length === 0;
    },
    /** Only what changed, so a name that has left its list since stays as it is. */
    changes: keys
      .filter((key) => !isFilled(key, keys) && valueOf(key.key).trim() !== before(key.key))
      .map(({ key }) => ({ key, value: valueOf(key).trim() || null })),
  };
}
