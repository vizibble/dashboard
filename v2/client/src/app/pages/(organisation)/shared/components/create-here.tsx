import { useState } from 'react';

import { SetUpFirst } from '@/app/pages/(organisation)/shared/components/set-up-first';
import { usePermission } from '@/app/pages/(organisation)/shared/hooks/use-permission';
import type { Creatable } from '@/app/pages/(organisation)/shared/types';
import { SearchSelect, type SearchSelectProps } from '@/app/shared/components/forms/search-select';

/** Opens the kind's own dialog over the current form, which stays as it was. */
function useCreateHere({ Dialog }: Creatable, onCreated: (id: string) => void) {
  const [name, setName] = useState<string>();

  const dialog = name !== undefined && (
    // React passes the dialog's submit on to the form around this, which must not submit too.
    <div className="contents" onSubmit={(event) => event.stopPropagation()}>
      <Dialog open initialName={name} onClose={() => setName(undefined)} onCreated={onCreated} />
    </div>
  );

  return { dialog, create: (initialName = '') => setName(initialName) };
}

/** Picks one `kind`, or makes a new one without leaving the form. */
export function LinkField({
  kind,
  ...select
}: { kind: Creatable } & Omit<SearchSelectProps, 'addLabel' | 'onAdd' | 'emptyText' | 'placeholder'>) {
  const { noun, permission } = kind;

  const allowed = usePermission(permission);

  const { dialog, create } = useCreateHere(kind, select.onChange);

  return (
    <>
      <SearchSelect
        {...select}
        placeholder={`Choose a ${noun}`}
        emptyText={allowed ? undefined : `No ${noun}s found. Ask your manager to add one.`}
        addLabel={(typed) => {
          if (!allowed) {
            return undefined;
          }

          return typed ? `New ${noun} “${typed}”` : `New ${noun}`;
        }}
        onAdd={create}
      />
      {dialog}
    </>
  );
}

/** For lists that are not a single choice: makes one here, and says so when there are none yet. */
export function CreateHere({
  kind,
  isEmpty,
  onCreated,
}: {
  kind: Creatable;
  isEmpty: boolean;
  onCreated: (id: string) => void;
}) {
  const allowed = usePermission(kind.permission);

  const { dialog, create } = useCreateHere(kind, onCreated);

  return (
    <>
      {(isEmpty || allowed) && (
        <SetUpFirst missing={isEmpty ? `No ${kind.noun}s yet.` : ''} permission={kind.permission}>
          <button type="button" onClick={() => create()}>
            Add a {kind.noun}
          </button>
        </SetUpFirst>
      )}
      {dialog}
    </>
  );
}
