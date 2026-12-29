import { PlusIcon } from '@phosphor-icons/react';
import type { ListOption, PickList } from '@vizibble/shared/lists';
import { useState } from 'react';
import { Link } from 'react-router-dom';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { SetUpFirst } from '@/app/pages/(organisation)/shared/components/set-up-first';
import { usePermissions } from '@/app/pages/(organisation)/shared/hooks/use-permission';
import { ListOptionDialog } from '@/app/pages/shifts-and-lists/components/list-option-dialog';
import { SetupRow } from '@/app/pages/shifts-and-lists/components/setup-row';
import { useFetchPickLists, useListMutations } from '@/app/pages/shifts-and-lists/shared/hooks/use-lists';
import { ConfirmDialog } from '@/app/shared/components/feedback/confirm-dialog';
import { FormSection, FormView } from '@/app/shared/components/layout/form-view';
import { ErrorState } from '@/app/shared/components/states/error-state';
import { Button } from '@/app/shared/components/ui/button';
import { Skeleton } from '@/app/shared/components/ui/skeleton';
import { toastError } from '@/app/shared/hooks/use-toast';

/** "Ideal units per hour 120, Die D-204": what choosing the entry sets. */
const filledText = ({ fills }: PickList, { values }: ListOption) =>
  fills
    .flatMap(({ key, label }) => {
      const set = values.find((value) => value.key === key);

      return set ? [`${label} ${set.value}`] : [];
    })
    .join(', ');

/** The lists the organisation's templates ask for: operators, items, stop reasons and its own. */
export function PickListsSection() {
  const { organisation } = useOrganisationContext();

  const { can } = usePermissions();

  const { data: all = [], isPending, isError, refetch } = useFetchPickLists(organisation.id);

  const lists = all.filter((entry) => entry.in_use);

  const { remove } = useListMutations(organisation.id);

  const [selected, setSelected] = useState<string>();

  const [editing, setEditing] = useState<{ list: PickList; option?: ListOption }>();

  const [deleting, setDeleting] = useState<ListOption & { list: string }>();

  const canEdit = can({ list: ['update'] });

  const list = lists.find((entry) => entry.parameter_id === selected) ?? lists[0];

  let content = <Skeleton className="h-24 w-full" />;

  if (isError) {
    content = (
      <ErrorState
        variant="inline"
        title="Could not load the lists"
        message="Please check your internet connection and try again."
        onRetry={() => void refetch()}
      />
    );
  } else if (!isPending && !list) {
    content = (
      <SetUpFirst
        missing="No lists yet. They appear when a template asks for something like an operator or item."
        permission={{ template: ['update'] }}
      >
        <Link to="/templates">Open templates</Link>
      </SetUpFirst>
    );
  } else if (list) {
    content = (
      <>
        <div role="group" aria-label="Lists" className="bg-muted flex w-fit flex-wrap rounded-3xl p-1">
          {lists.map((entry) => (
            <button
              key={entry.parameter_id}
              type="button"
              aria-pressed={entry === list}
              onClick={() => setSelected(entry.parameter_id)}
              className="text-muted-foreground hover:text-foreground aria-pressed:bg-card aria-pressed:text-foreground focus-visible:ring-ring min-h-9 cursor-pointer rounded-full px-3 text-sm focus-visible:ring-2 focus-visible:outline-none aria-pressed:shadow-sm"
            >
              {entry.label} <span className="font-semibold tabular-nums">{entry.options.length}</span>
            </button>
          ))}
        </div>
        {list.options.length === 0 ? (
          <p className="text-muted-foreground text-sm">No {list.label.toLowerCase()} entries yet.</p>
        ) : (
          <ul className="divide-y">
            {list.options.map((option) => (
              <SetupRow
                key={option.id}
                name={option.name}
                detail={filledText(list, option)}
                canEdit={canEdit}
                onEdit={() => setEditing({ list, option })}
                onDelete={() => setDeleting({ ...option, list: list.label.toLowerCase() })}
              />
            ))}
          </ul>
        )}
      </>
    );
  }

  return (
    <>
      <FormView>
        <FormSection
          title="Lists"
          columns={1}
          actions={
            canEdit &&
            list && (
              <Button size="sm" onClick={() => setEditing({ list })}>
                <PlusIcon aria-hidden="true" /> Add {list.label.toLowerCase()}
              </Button>
            )
          }
        >
          {content}
        </FormSection>
      </FormView>
      {editing && (
        <ListOptionDialog list={editing.list} option={editing.option} onClose={() => setEditing(undefined)} />
      )}
      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(undefined)}
        onConfirm={() =>
          deleting &&
          remove.mutate(deleting.id, {
            onSuccess: () => setDeleting(undefined),
            onError: (error) => toastError("Couldn't delete", error),
          })
        }
        title={`Delete ${deleting?.name} from the ${deleting?.list} list?`}
        description="It can no longer be picked. Past records keep the name."
        confirmLabel={`Delete ${deleting?.list}`}
        destructive
        isPending={remove.isPending}
      />
    </>
  );
}
