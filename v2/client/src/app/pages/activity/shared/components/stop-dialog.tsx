import type { Stop, StopReason } from '@vizibble/shared/activity';
import { useState } from 'react';
import { Link } from 'react-router-dom';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { useDeleteStop, useSaveStop } from '@/app/pages/activity/shared/hooks/use-activity-mutations';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/app/shared/components/ui/select';
import { toast, toastError } from '@/app/shared/hooks/use-toast';
import { getErrorMessage } from '@/app/shared/utils/api/error-message';

/** Says why a device stopped, or corrects that (`stop`). The times default to the detected stop. */
export function StopDialog({
  deviceId,
  reasons,
  stop,
  draft,
  canDelete,
  onClose,
}: {
  deviceId: string;
  reasons: StopReason[];
  stop?: Stop;
  draft?: { from: Date; to: Date };
  canDelete: boolean;
  onClose: () => void;
}) {
  const { organisation } = useOrganisationContext();

  const [reasonId, setReasonId] = useState(stop?.reason_id ?? '');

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
        {reasons.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            No stop reasons yet. Add them under{' '}
            <Link to="/production-setup" className="text-primary hover:underline">
              Production setup
            </Link>
            .
          </p>
        ) : (
          <form
            className="space-y-4"
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              setSubmitted(true);
              if (reasonId && startsAt && endsAt && !endError) {
                save.mutate(
                  {
                    stopId: stop?.id,
                    values: {
                      reason_id: reasonId,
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
            <Field>
              <FieldLabel htmlFor="stop-reason" required>
                Reason
              </FieldLabel>
              <Select value={reasonId} disabled={isPending} onValueChange={setReasonId}>
                <SelectTrigger id="stop-reason" className="w-full">
                  <SelectValue placeholder="Select a reason" />
                </SelectTrigger>
                <SelectContent>
                  {reasons.map((reason) => (
                    <SelectItem key={reason.id} value={reason.id}>
                      {reason.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FieldError>{submitted && !reasonId ? 'Choose a reason.' : null}</FieldError>
            </Field>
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
