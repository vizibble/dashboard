import { oeeContextKeys } from '@vizibble/shared/context';
import type { JobCard } from '@vizibble/shared/job-cards';
import { useState } from 'react';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { useJobCardMutations } from '@/app/pages/job-cards/shared/hooks/use-job-card-mutations';
import { useFetchDeviceContext } from '@/app/pages/job-cards/shared/hooks/use-job-card-queries';
import { formatCount } from '@/app/pages/job-cards/shared/lib/job';
import { SPEED_KEYS } from '@/app/pages/job-cards/shared/lib/job-fields';
import { Button } from '@/app/shared/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/app/shared/components/ui/dialog';
import { FieldError, FieldLabel } from '@/app/shared/components/ui/field';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/app/shared/components/ui/select';
import { toast } from '@/app/shared/hooks/use-toast';
import { getErrorMessage } from '@/app/shared/utils/api/error-message';

/** Speed comes from the item again on the new machine, and rejects stay with the job that made them. */
const NOT_CARRIED: string[] = [oeeContextKeys.rejected, ...SPEED_KEYS];

/** Carries a job on: a paused one (`Continue`), or a running one onto another machine (`Move`). */
export function ContinueDialog({
  job,
  remaining,
  machines,
  onClose,
}: {
  job: JobCard;
  /** What is left of the target, if it has one. */
  remaining: number | null;
  /** Machines without a running job. */
  machines: { id: string; name: string }[];
  onClose: () => void;
}) {
  const { organisation } = useOrganisationContext();

  const move = !job.ended_at;

  const [deviceId, setDeviceId] = useState(
    machines.some((machine) => machine.id === job.device_id) ? job.device_id : '',
  );

  const { data: deviceContext } = useFetchDeviceContext(organisation.id, deviceId);

  const { create, update } = useJobCardMutations(organisation.id);

  const title = move ? 'Move job' : 'Continue job';

  const [submitted, setSubmitted] = useState(false);

  const submit = async () => {
    setSubmitted(true);
    if (!deviceId) {
      return;
    }
    const keys = deviceContext?.current.map((key) => key.key) ?? [];

    const values = job.values
      .filter((value) => keys.includes(value.key) && !NOT_CARRIED.includes(value.key))
      .map(({ key, value }) => ({ key, value: key === 'target' ? (remaining ?? value) : value }))
      .filter((value) => value.value !== null);

    const now = new Date().toISOString();

    let paused = false;

    try {
      if (move) {
        await update.mutateAsync({ id: job.id, values: { ended_at: now, paused: true, remaining } });
        paused = true;
      }
      await create.mutateAsync({ device_id: deviceId, started_at: now, values, continues: job.id });
      toast({ variant: 'success', title: move ? 'Job moved' : 'Job continued' });
      onClose();
    } catch (cause) {
      toast({
        variant: 'destructive',
        title: paused ? 'The job is paused but did not start again' : `Couldn't ${title.toLowerCase()}`,
        description: getErrorMessage(cause),
      });
      if (paused) {
        onClose();
      }
    }
  };

  const isPending = create.isPending || update.isPending;

  return (
    <Dialog open onOpenChange={(open) => !open && !isPending && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {remaining === null ? 'The same details carry over.' : `${formatCount(remaining)} left to make.`}
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <div className="grid gap-2">
            <FieldLabel htmlFor="continue-machine" required>
              Machine
            </FieldLabel>
            <Select value={deviceId} onValueChange={setDeviceId}>
              <SelectTrigger id="continue-machine" className="w-full">
                <SelectValue placeholder={machines.length ? 'Choose a machine' : 'No machine is free'} />
              </SelectTrigger>
              <SelectContent>
                {machines.map((machine) => (
                  <SelectItem key={machine.id} value={machine.id}>
                    {machine.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {machines.length === 0 ? (
              <p className="text-muted-foreground text-sm">
                No machine is free. End a job on another machine first.
              </p>
            ) : (
              <FieldError>{submitted && !deviceId ? 'Choose a machine.' : null}</FieldError>
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" disabled={isPending} onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="submit"
              loading={isPending}
              disabled={machines.length === 0 || (Boolean(deviceId) && !deviceContext)}
            >
              {title}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
