import { PencilSimpleIcon, PlusIcon, TrashIcon } from '@phosphor-icons/react';
import type { ListOption, PickList } from '@vizibble/shared/lists';
import { useState } from 'react';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { usePermissions } from '@/app/pages/(organisation)/shared/hooks/use-permission';
import { ListOptionDialog } from '@/app/pages/production-setup/components/list-option-dialog';
import { useFetchPickLists, useListMutations } from '@/app/pages/production-setup/shared/hooks/use-lists';
import { ConfirmDialog } from '@/app/shared/components/feedback/confirm-dialog';
import { FormSection, FormView } from '@/app/shared/components/layout/form-view';
import { Button } from '@/app/shared/components/ui/button';
import { toast } from '@/app/shared/hooks/use-toast';
import { getErrorMessage } from '@/app/shared/utils/api/error-message';

/** The operators, items and other names people pick from on the shop floor. */
export function PickListsSection() {
  const { organisation } = useOrganisationContext();

  const { can } = usePermissions();

  const { data: lists = [] } = useFetchPickLists(organisation.id);

  const { remove } = useListMutations(organisation.id);

  const [editing, setEditing] = useState<{ list: PickList; option?: ListOption }>();

  const [deleting, setDeleting] = useState<ListOption & { list: string }>();

  const canEdit = can({ list: ['update'] });

  return (
    <>
      {lists.map((list) => (
        <FormView key={list.parameter_id}>
          <FormSection
            title={`${list.label} list`}
            columns={1}
            actions={
              canEdit && (
                <Button size="sm" onClick={() => setEditing({ list })}>
                  <PlusIcon aria-hidden="true" /> Add {list.label.toLowerCase()}
                </Button>
              )
            }
          >
            {list.options.length === 0 ? (
              <p className="text-muted-foreground text-sm">No {list.label.toLowerCase()}s yet.</p>
            ) : (
              <ul className="divide-y text-sm">
                {list.options.map((option) => (
                  <li key={option.id} className="flex items-center justify-between gap-3 py-1.5">
                    <span>
                      {option.name}
                      {option.ideal_rate !== null && (
                        <span className="text-muted-foreground"> · {option.ideal_rate} per hour</span>
                      )}
                    </span>
                    {canEdit && (
                      <div className="flex gap-1">
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          className="text-muted-foreground"
                          aria-label={`Edit ${option.name}`}
                          onClick={() => setEditing({ list, option })}
                        >
                          <PencilSimpleIcon aria-hidden="true" />
                        </Button>
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          className="text-muted-foreground hover:text-destructive"
                          aria-label={`Delete ${option.name}`}
                          onClick={() => setDeleting({ ...option, list: list.label.toLowerCase() })}
                        >
                          <TrashIcon aria-hidden="true" />
                        </Button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </FormSection>
        </FormView>
      ))}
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
            onError: (error) =>
              toast({
                variant: 'destructive',
                title: "Couldn't delete",
                description: getErrorMessage(error),
              }),
          })
        }
        title={`Delete ${deleting?.name} from the ${deleting?.list} list?`}
        description="It can no longer be picked for new jobs. Past jobs keep the name."
        confirmLabel={`Delete ${deleting?.list}`}
        destructive
        isPending={remove.isPending}
      />
    </>
  );
}
