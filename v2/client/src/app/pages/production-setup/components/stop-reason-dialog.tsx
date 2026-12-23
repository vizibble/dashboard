import type { StopReason } from '@vizibble/shared/activity';
import { useState } from 'react';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { useSaveStopReason } from '@/app/pages/production-setup/shared/hooks/use-stop-reason-mutations';
import { Button } from '@/app/shared/components/ui/button';
import { Checkbox } from '@/app/shared/components/ui/checkbox';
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
import { toast } from '@/app/shared/hooks/use-toast';
import { getErrorMessage } from '@/app/shared/utils/api/error-message';

export function StopReasonDialog({ reason, onClose }: { reason?: StopReason; onClose: () => void }) {
  const { organisation } = useOrganisationContext();

  const [name, setName] = useState(reason?.name ?? '');

  const [planned, setPlanned] = useState(reason?.planned ?? false);

  const save = useSaveStopReason(organisation.id);

  const { isPending, error } = save;

  return (
    <Dialog open onOpenChange={(open) => !open && !isPending && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{reason ? 'Edit stop reason' : 'Add stop reason'}</DialogTitle>
          <DialogDescription>Picked when someone says why a machine stopped.</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            save.mutate(
              { reasonId: reason?.id, values: { name: name.trim(), planned } },
              {
                onSuccess: () => {
                  toast({ variant: 'success', title: 'Stop reason saved' });
                  onClose();
                },
              },
            );
          }}
        >
          <Field>
            <FieldLabel htmlFor="reason-name" required>
              Name
            </FieldLabel>
            <Input
              id="reason-name"
              // eslint-disable-next-line jsx-a11y/no-autofocus -- first field of the dialog.
              autoFocus
              maxLength={80}
              value={name}
              disabled={isPending}
              onChange={(event) => setName(event.target.value)}
            />
          </Field>
          <div className="flex items-center gap-2">
            <Checkbox
              id="reason-planned"
              checked={planned}
              disabled={isPending}
              onCheckedChange={setPlanned}
            />
            <FieldLabel htmlFor="reason-planned">Planned stop</FieldLabel>
          </div>
          <FieldError>{error ? getErrorMessage(error) : undefined}</FieldError>
          <DialogFooter>
            <Button type="button" variant="ghost" disabled={isPending} onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" loading={isPending} loadingText="Saving…" disabled={!name.trim()}>
              {reason ? 'Save reason' : 'Add reason'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
