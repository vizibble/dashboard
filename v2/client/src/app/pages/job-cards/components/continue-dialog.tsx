import { oeeContextKeys } from '@vizibble/shared/context';
import type { JobCard } from '@vizibble/shared/job-cards';
import { useState } from 'react';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { useJobCardMutations } from '@/app/pages/job-cards/shared/hooks/use-job-card-mutations';
import { useFetchDeviceContext } from '@/app/pages/job-cards/shared/hooks/use-job-card-queries';
import { formatCount } from '@/app/pages/job-cards/shared/lib/job';
import { isEntered, isFilled } from '@/app/pages/job-cards/shared/lib/job-fields';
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

/** Carries a job on: a paused one (`Continue`), or a running one onto another device (`Move`). */
export function ContinueDialog({
  job,
  remaining,
  devices,
  onClose,
}: {
  job: JobCard;
  /** What is left of the target, if it has one. */
  remaining: number | null;
  /** Devices without a running job. */
  devices: { id: string; name: string }[];
  onClose: () => void;
}) {
  const { organisation } = useOrganisationContext();

  const move = !job.ended_at;

  const [deviceId, setDeviceId] = useState(
    devices.some((device) => device.id === job.device_id) ? job.device_id : '',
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
    const keys = deviceContext?.current ?? [];

    const values = job.values
      // Filled details are set again on the new device; rejects stay with the job that made them.
      .filter(
        (value) => keys.some((key) => key.id === value.id) && isEntered(value) && !isFilled(value, keys),
      )
      .map(({ key, value }) => ({ key, value: key === oeeContextKeys.target ? (remaining ?? value) : value }))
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
            <FieldLabel htmlFor="continue-device" required>
              Device
            </FieldLabel>
            <Select value={deviceId} onValueChange={setDeviceId}>
              <SelectTrigger id="continue-device" className="w-full">
                <SelectValue placeholder={devices.length ? 'Choose a device' : 'No device is free'} />
              </SelectTrigger>
              <SelectContent>
                {devices.map((device) => (
                  <SelectItem key={device.id} value={device.id}>
                    {device.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {devices.length === 0 ? (
              <p className="text-muted-foreground text-sm">
                No device is free. End a job on another device first.
              </p>
            ) : (
              <FieldError>{submitted && !deviceId ? 'Choose a device.' : null}</FieldError>
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" disabled={isPending} onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="submit"
              loading={isPending}
              disabled={devices.length === 0 || (Boolean(deviceId) && !deviceContext)}
            >
              {title}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
