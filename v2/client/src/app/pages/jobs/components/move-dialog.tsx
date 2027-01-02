import type { Job } from '@vizibble/shared/jobs';
import { useState } from 'react';

import type { useJobActions } from '@/app/pages/jobs/shared/hooks/use-job-actions';
import { jobTitle } from '@/app/pages/jobs/shared/lib/job';
import { Button } from '@/app/shared/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/app/shared/components/ui/dialog';
import { FieldLabel } from '@/app/shared/components/ui/field';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/app/shared/components/ui/select';

/** Carries a running job on, on another device. */
export function MoveDialog({
  job,
  devices,
  actions,
  onClose,
}: {
  job: Job;
  /** Devices without a running job. */
  devices: { id: string; name: string }[];
  actions: ReturnType<typeof useJobActions>;
  onClose: () => void;
}) {
  const [deviceId, setDeviceId] = useState('');

  return (
    <Dialog open onOpenChange={(open) => !open && !actions.isPending && onClose()}>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>Move {jobTitle(job)}</DialogTitle>
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            void actions.start(job, deviceId).then((ok) => ok && onClose());
          }}
        >
          <div className="grid gap-2">
            <FieldLabel htmlFor="move-device">Device</FieldLabel>
            <Select value={deviceId} onValueChange={setDeviceId}>
              <SelectTrigger id="move-device" className="w-full">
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
          </div>
          <DialogFooter>
            <Button variant="ghost" disabled={actions.isPending} onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" loading={actions.isPending} disabled={!deviceId}>
              Move
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
