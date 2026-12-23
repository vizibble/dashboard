import { toastError } from '@/app/shared/hooks/use-toast';
import { PencilSimpleIcon, PlusIcon, TrashIcon } from '@phosphor-icons/react';
import type { StopReason } from '@vizibble/shared/activity';
import { useState } from 'react';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { usePermissions } from '@/app/pages/(organisation)/shared/hooks/use-permission';
import { ReadOnlyNote } from '@/app/pages/production-setup/components/read-only-note';
import { StopReasonDialog } from '@/app/pages/production-setup/components/stop-reason-dialog';
import {
  useAddStopReasons,
  useDeleteStopReason,
} from '@/app/pages/production-setup/shared/hooks/use-stop-reason-mutations';
import { useFetchStopReasons } from '@/app/pages/production-setup/shared/hooks/use-stop-reason-queries';
import { ConfirmDialog } from '@/app/shared/components/feedback/confirm-dialog';
import { FormSection, FormView } from '@/app/shared/components/layout/form-view';
import { Button } from '@/app/shared/components/ui/button';
import { Skeleton } from '@/app/shared/components/ui/skeleton';
import { toast } from '@/app/shared/hooks/use-toast';

/** The usual reasons on Indian shop floors. */
const COMMON_REASONS = [
  { name: 'Power cut' },
  { name: 'Breakdown' },
  { name: 'No material' },
  { name: 'No operator' },
  { name: 'Setup / changeover' },
  { name: 'Quality issue' },
  { name: 'Other' },
  { name: 'Planned maintenance', planned: true },
];

/** The list of reasons people pick from when a device stopped. Each change saves at once. */
export function StopReasonsSection() {
  const { organisation } = useOrganisationContext();

  const { can } = usePermissions();

  const { data: reasons = [], isPending } = useFetchStopReasons(organisation.id);

  const addCommon = useAddStopReasons(organisation.id);

  const remove = useDeleteStopReason(organisation.id);

  const [editing, setEditing] = useState<{ reason?: StopReason }>();

  const [deleting, setDeleting] = useState<StopReason>();

  const canEdit = can({ production: ['update'] });

  let content = <Skeleton className="h-24 w-full" />;

  if (!isPending && reasons.length === 0) {
    content = <p className="text-muted-foreground text-sm">No stop reasons yet.</p>;
  } else if (!isPending) {
    content = (
      <ul className="divide-y text-sm">
        {reasons.map((reason) => (
          <li key={reason.id} className="flex items-center justify-between gap-3 py-1.5">
            <span>
              {reason.name}
              {reason.planned && <span className="text-muted-foreground"> · Planned</span>}
            </span>
            {canEdit && (
              <div className="flex gap-1">
                <Button
                  size="icon-sm"
                  variant="ghost"
                  className="text-muted-foreground"
                  aria-label={`Edit ${reason.name}`}
                  onClick={() => setEditing({ reason })}
                >
                  <PencilSimpleIcon aria-hidden="true" />
                </Button>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  className="text-muted-foreground hover:text-destructive"
                  aria-label={`Delete ${reason.name}`}
                  onClick={() => setDeleting(reason)}
                >
                  <TrashIcon aria-hidden="true" />
                </Button>
              </div>
            )}
          </li>
        ))}
      </ul>
    );
  }

  return (
    <FormView>
      <FormSection
        title="Stop reasons"
        columns={1}
        actions={
          canEdit && (
            <>
              {reasons.length === 0 && !isPending && (
                <Button
                  size="sm"
                  variant="outline"
                  loading={addCommon.isPending}
                  onClick={() =>
                    addCommon.mutate(COMMON_REASONS, {
                      onSuccess: () => toast({ variant: 'success', title: 'Common reasons added' }),
                      onError: (cause) => toastError("Couldn't add", cause),
                    })
                  }
                >
                  Add common reasons
                </Button>
              )}
              <Button size="sm" onClick={() => setEditing({})}>
                <PlusIcon aria-hidden="true" /> Add reason
              </Button>
            </>
          )
        }
      >
        {!canEdit && <ReadOnlyNote />}
        {content}
      </FormSection>
      {editing && <StopReasonDialog reason={editing.reason} onClose={() => setEditing(undefined)} />}
      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(undefined)}
        onConfirm={() =>
          deleting &&
          remove.mutate(deleting.id, {
            onSuccess: () => setDeleting(undefined),
            onError: (cause) => toastError("Couldn't delete the reason", cause),
          })
        }
        title={`Delete stop reason "${deleting?.name}"?`}
        description="It can no longer be picked. A reason already used on a stop can't be deleted."
        confirmLabel="Delete reason"
        destructive
        isPending={remove.isPending}
      />
    </FormView>
  );
}
