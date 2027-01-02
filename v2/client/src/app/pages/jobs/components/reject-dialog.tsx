import type { JobRun } from '@vizibble/shared/jobs';
import { useState } from 'react';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { MissingFields } from '@/app/pages/jobs/components/missing-fields';
import { RejectFields } from '@/app/pages/jobs/components/reject-fields';
import { useJobMutations } from '@/app/pages/jobs/shared/hooks/use-job-mutations';
import { useFetchDeviceContext } from '@/app/pages/jobs/shared/hooks/use-job-queries';
import { useKeyValues } from '@/app/pages/jobs/shared/hooks/use-key-values';
import { deviceRejects, formatCount, operatorsOf } from '@/app/pages/jobs/shared/lib/job';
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

export function RejectDialog({ run, onClose }: { run: JobRun; onClose: () => void }) {
  const { organisation } = useOrganisationContext();

  const { addReject } = useJobMutations(organisation.id);

  const [quantity, setQuantity] = useState('');

  const { data: context } = useFetchDeviceContext(organisation.id, run.device_id);

  const details = useKeyValues(context?.reject ?? []);

  const operators = operatorsOf(run);

  const device = deviceRejects(run);

  const [operator, setOperator] = useState(operators.at(-1) ?? '');

  const [at, setAt] = useState<string | null>(null);

  const [quantityError, setQuantityError] = useState<string | null>(null);

  return (
    <Dialog open onOpenChange={(open) => !open && !addReject.isPending && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add rejection on {run.device_name}</DialogTitle>
          <DialogDescription>{device > 0 ? `Device counted ${formatCount(device)}` : ''}</DialogDescription>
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
                runId: run.id,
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
            quantityError={quantityError}
          />
          {context?.reject.length === 0 && <MissingFields deviceId={run.device_id} />}
          <DateTimeField id="reject-time" label="Time" value={at} onChange={setAt} />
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
