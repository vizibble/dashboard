import type { Stop } from '@vizibble/shared/activity';
import { useState } from 'react';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { useDeleteStop, useSaveStop } from '@/app/pages/activity/shared/hooks/use-activity-mutations';
import { KeyFields } from '@/app/pages/job-cards/components/key-fields';
import { MissingFields } from '@/app/pages/job-cards/components/missing-fields';
import { useFetchDeviceContext } from '@/app/pages/job-cards/shared/hooks/use-job-card-queries';
import { useKeyValues } from '@/app/pages/job-cards/shared/hooks/use-key-values';
import { ConfirmDialog } from '@/app/shared/components/feedback/confirm-dialog';
import { DateTimeField } from '@/app/shared/components/forms/date-time-field';
import { Button } from '@/app/shared/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/app/shared/components/ui/dialog';
import { Field, FieldError, FieldLabel } from '@/app/shared/components/ui/field';
import { Input } from '@/app/shared/components/ui/input';
import { Spinner } from '@/app/shared/components/ui/spinner';
import { toast, toastError } from '@/app/shared/hooks/use-toast';
import { getErrorMessage } from '@/app/shared/utils/api/error-message';

/** Says why a device stopped, or corrects that (`stop`). The times default to the detected stop. */
export function StopDialog({
  deviceId,
  stop,
  draft,
  canDelete,
  onClose,
}: {
  deviceId: string;
  stop?: Stop;
  draft?: { from: Date; to: Date };
  canDelete: boolean;
  onClose: () => void;
}) {
  const { organisation } = useOrganisationContext();

  const context = useFetchDeviceContext(organisation.id, deviceId);

  const details = useKeyValues(context.data?.stop ?? [], stop?.values);

  const [startsAt, setStartsAt] = useState<string | null>(
    (stop?.starts_at ?? draft?.from ?? new Date()).toISOString(),
  );

  const [endsAt, setEndsAt] = useState<string | null>((stop?.ends_at ?? draft?.to)?.toISOString() ?? null);

  const [note, setNote] = useState(stop?.note ?? '');

  const save = useSaveStop(organisation.id, deviceId);

  const remove = useDeleteStop(organisation.id);

  const isPending = save.isPending || remove.isPending;

  const [submitted, setSubmitted] = useState(false);

  const [confirmDelete, setConfirmDelete] = useState(false);

  const action = stop ? 'Change stop reason' : 'Add stop reason';

  const endError =
    endsAt && (!startsAt || endsAt > startsAt) ? null : "'Started again' must be after 'Stopped at'.";

  const done = (title: string) => () => {
    toast({ variant: 'success', title });
    onClose();
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !isPending && !confirmDelete && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{action}</DialogTitle>
          <DialogDescription>Pick the reason. Adjust the times if they are not right.</DialogDescription>
        </DialogHeader>
        {context.isPending && <Spinner className="mx-auto" />}
        {context.isError && (
          <div className="flex items-center justify-between gap-2">
            <p className="text-destructive text-sm">Couldn&apos;t load the form.</p>
            <Button variant="outline" size="sm" onClick={() => void context.refetch()}>
              Try again
            </Button>
          </div>
        )}
        {context.data && (
          <form
            className="space-y-4"
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              setSubmitted(true);
              if (details.check() && startsAt && endsAt && !endError) {
                save.mutate(
                  {
                    stopId: stop?.id,
                    values: {
                      values: details.changes,
                      starts_at: startsAt,
                      ends_at: endsAt,
                      note: note.trim() || null,
                    },
                  },
                  { onSuccess: done(stop ? 'Stop reason changed' : 'Stop reason added') },
                );
              }
            }}
          >
            <KeyFields idPrefix="stop" {...details.fields} />
            {context.data.stop.length === 0 && <MissingFields deviceId={deviceId} />}
            <div className="grid gap-4">
              <DateTimeField
                id="stop-from"
                label="Stopped at"
                value={startsAt}
                onChange={setStartsAt}
                required
                error={submitted && !startsAt ? 'Enter when it stopped.' : null}
              />
              <DateTimeField
                id="stop-to"
                label="Started again at"
                value={endsAt}
                onChange={setEndsAt}
                required
                error={submitted ? endError : null}
              />
            </div>
            <Field>
              <FieldLabel htmlFor="stop-note">Note</FieldLabel>
              <Input
                id="stop-note"
                maxLength={500}
                value={note}
                disabled={isPending}
                onChange={(event) => setNote(event.target.value)}
              />
            </Field>
            <FieldError>{save.error ? getErrorMessage(save.error) : undefined}</FieldError>
            <DialogFooter>
              {stop && canDelete && (
                <Button
                  type="button"
                  variant="ghost"
                  className="text-destructive mr-auto"
                  disabled={isPending}
                  onClick={() => setConfirmDelete(true)}
                >
                  Delete entry
                </Button>
              )}
              <Button type="button" variant="ghost" disabled={isPending} onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" loading={save.isPending} loadingText="Saving…" disabled={isPending}>
                {action}
              </Button>
            </DialogFooter>
          </form>
        )}
        <ConfirmDialog
          open={confirmDelete}
          onClose={() => setConfirmDelete(false)}
          onConfirm={() => {
            if (stop) {
              remove.mutate(stop.id, {
                onSuccess: done('Entry deleted'),
                onError: (cause) => toastError("Couldn't delete the entry", cause),
              });
            }
          }}
          title="Delete this stop reason entry?"
          description="The stop will show as having no reason."
          confirmLabel="Delete entry"
          destructive
          isPending={remove.isPending}
        />
      </DialogContent>
    </Dialog>
  );
}
