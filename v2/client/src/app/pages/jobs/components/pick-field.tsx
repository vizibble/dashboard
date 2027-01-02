import { useState } from 'react';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { ListOptionDialog } from '@/app/pages/shifts-and-lists/components/list-option-dialog';
import {
  useAddableList,
  useListMutations,
  useListOptions,
} from '@/app/pages/shifts-and-lists/shared/hooks/use-lists';
import { SearchSelect } from '@/app/shared/components/forms/search-select';
import { toastError } from '@/app/shared/hooks/use-toast';

/** Picks a name from the organisation's list for `listKey`, or adds a missing one to it. */
export function PickField({
  id,
  label,
  listKey,
  value,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  listKey: string;
  onChange: (value: string) => void;
}) {
  const { organisation } = useOrganisationContext();

  const options = useListOptions(organisation.id, listKey);

  const list = useAddableList(organisation.id, listKey);

  const { save } = useListMutations(organisation.id);

  /** The name being added, while the rest of its entry is filled in. */
  const [adding, setAdding] = useState<string>();

  const add = (name: string) => {
    if (!list) {
      return;
    }
    // An item also sets things like its ideal rate, so ask for those too.
    if (list.fills.length > 0) {
      setAdding(name);

      return;
    }
    save.mutate(
      { parameterId: list.parameter_id, values: { name } },
      {
        onSuccess: () => onChange(name),
        onError: (cause) => toastError(`Couldn't add ${name}`, cause),
      },
    );
  };

  return (
    <>
      <SearchSelect
        id={id}
        value={value}
        options={options.map(({ name }) => ({ id: name, label: name }))}
        onChange={onChange}
        placeholder={`Choose ${label.toLowerCase()}`}
        searchPlaceholder={list ? 'Search or add new' : 'Search'}
        emptyText={list ? 'Type a name to add it.' : 'Not in the list. Ask your manager to add it.'}
        clearable
        disabled={save.isPending}
        addLabel={(typed) => (list && typed ? `Add “${typed}”` : undefined)}
        onAdd={add}
      />
      {list && adding !== undefined && (
        <ListOptionDialog
          list={list}
          initialName={adding}
          onSaved={onChange}
          onClose={() => setAdding(undefined)}
        />
      )}
    </>
  );
}
