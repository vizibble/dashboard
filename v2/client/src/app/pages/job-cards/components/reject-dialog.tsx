import type { JobCard } from '@vizibble/shared/job-cards';
import { useState } from 'react';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { MissingFields } from '@/app/pages/job-cards/components/missing-fields';
import { RejectFields } from '@/app/pages/job-cards/components/reject-fields';
import { useJobCardMutations } from '@/app/pages/job-cards/shared/hooks/use-job-card-mutations';
import { useFetchDeviceContext } from '@/app/pages/job-cards/shared/hooks/use-job-card-queries';
import { useKeyValues } from '@/app/pages/job-cards/shared/hooks/use-key-values';
import { deviceRejects, formatCount, operatorsOf } from '@/app/pages/job-cards/shared/lib/job';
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
import { toast, toastError } from '@/app/shared/hooks/use-toast';

export function RejectDialog({ job, onClose }: { job: JobCard; onClose: () => void }) {
  const { organisation } = useOrganisationContext();

  const { addReject } = useJobCardMutations(organisation.id);

  const [quantity, setQuantity] = useState('');

  const { data: context } = useFetchDeviceContext(organisation.id, job.device_id);

  const details = useKeyValues(context?.reject ?? []);

  const operators = operatorsOf(job);

  const device = deviceRejects(job);

  const [operator, setOperator] = useState(operators.at(-1) ?? '');

  const [at, setAt] = useState<string | null>(null);

  const [quantityError, setQuantityError] = useState<string | null>(null);

  return (
    <Dialog open onOpenChange={(open) => !open && !addReject.isPending && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add rejection on {job.device_name}</DialogTitle>
          <DialogDescription>
            {device > 0
              ? `Device counted ${formatCount(device)}. Say why here; these are not added on top unless they pass that count.`
              : 'Adds to what is already recorded for this job.'}
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            const complete = details.check();

            if (!(Number(quantity) > 0)) {
              setQuantityError('Enter how many pieces were rejected.');

              return;
            }
            if (!complete) {
              return;
            }
            addReject.mutate(
              {
                id: job.id,
                values: {
                  quantity: Number(quantity),
                  values: details.changes,
                  operator: operators.length > 1 ? operator : null,
                  at: at ?? undefined,
                },
              },
              {
                onSuccess: () => {
                  toast({ variant: 'success', title: 'Rejection added' });
                  onClose();
                },
                onError: (cause) => toastError("Couldn't add the rejection", cause),
              },
            );
          }}
        >
          <RejectFields
            operators={operators}
            operator={operator}
            onOperator={setOperator}
            quantity={quantity}
            fields={details.fields}
            onQuantity={(value) => {
              setQuantity(value);
              setQuantityError(null);
            }}
            quantityRequired
            quantityError={quantityError}
          />
          {context?.reject.length === 0 && <MissingFields deviceId={job.device_id} />}
          <DateTimeField id="reject-time" label="Time of rejection, if not now" value={at} onChange={setAt} />
          <DialogFooter>
            <Button type="button" variant="ghost" disabled={addReject.isPending} onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" loading={addReject.isPending} disabled={!context}>
              Add rejection
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
