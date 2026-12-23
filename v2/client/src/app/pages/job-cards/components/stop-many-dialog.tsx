import type { StopReason } from '@vizibble/shared/activity';
import { useState } from 'react';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { useSaveStops } from '@/app/pages/activity/shared/hooks/use-activity-mutations';
import { DateTimeField } from '@/app/shared/components/forms/date-time-field';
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
import { FieldError, FieldLabel } from '@/app/shared/components/ui/field';
import { Label } from '@/app/shared/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/app/shared/components/ui/select';
import { toast } from '@/app/shared/hooks/use-toast';

/** One reason for several machines at once, e.g. a power cut. */
export function StopManyDialog({
  machines,
  stopped,
  reasons,
  onClose,
}: {
  machines: { id: string; name: string }[];
  /** Machines stopped right now, ticked to begin with. */
  stopped: string[];
  reasons: StopReason[];
  onClose: () => void;
}) {
  const { organisation } = useOrganisationContext();

  const save = useSaveStops(organisation.id);

  const [selected, setSelected] = useState(stopped);

  const [reasonId, setReasonId] = useState('');

  const [from, setFrom] = useState<string | null>(null);

  const [to, setTo] = useState<string | null>(null);

  const [submitted, setSubmitted] = useState(false);

  const errors = {
    reason: reasonId ? null : 'Choose a reason.',
    from: from ? null : 'Enter when they stopped.',
    to: to && (!from || to > from) ? null : "'Started again' must be after 'Stopped at'.",
    machines: selected.length > 0 ? null : 'Tick at least one machine.',
  };

  const toggle = (id: string, on: boolean) =>
    setSelected((current) => (on ? [...current, id] : current.filter((item) => item !== id)));

  const submit = () => {
    setSubmitted(true);
    if (!from || !to || Object.values(errors).some(Boolean)) {
      return;
    }
    save.mutate(
      { deviceIds: selected, values: { reason_id: reasonId, starts_at: from, ends_at: to } },
      {
        onSuccess: (failed) => {
          if (failed > 0) {
            toast({
              variant: 'destructive',
              title: `Not saved on ${failed} of ${selected.length} machines`,
              description: 'A reason may already be recorded for that time.',
            });
          } else {
            toast({ variant: 'success', title: 'Stop reason added' });
          }
          onClose();
        },
      },
    );
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !save.isPending && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add stop reason for several machines</DialogTitle>
          <DialogDescription>For a power cut or anything that stopped several at once.</DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
        >
          <div className="grid gap-2">
            <FieldLabel htmlFor="many-reason" required>
              Reason
            </FieldLabel>
            <Select value={reasonId} onValueChange={setReasonId}>
              <SelectTrigger id="many-reason" className="w-full">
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
            <FieldError>{submitted ? errors.reason : null}</FieldError>
          </div>
          <DateTimeField
            id="many-from"
            label="Stopped at"
            value={from}
            onChange={setFrom}
            required
            error={submitted ? errors.from : null}
          />
          <DateTimeField
            id="many-to"
            label="Started again at"
            value={to}
            onChange={setTo}
            required
            error={submitted ? errors.to : null}
          />
          <fieldset className="grid max-h-48 gap-1 overflow-y-auto">
            <legend className="mb-2 text-sm font-medium">
              Machines <span aria-hidden="true">*</span>
            </legend>
            {machines.map((machine) => (
              <div key={machine.id} className="flex min-h-9 items-center gap-2 pointer-coarse:min-h-11">
                <Checkbox
                  id={`many-${machine.id}`}
                  checked={selected.includes(machine.id)}
                  onCheckedChange={(on) => toggle(machine.id, on)}
                />
                <Label htmlFor={`many-${machine.id}`}>{machine.name}</Label>
              </div>
            ))}
          </fieldset>
          <FieldError>{submitted ? errors.machines : null}</FieldError>
          <DialogFooter>
            <Button type="button" variant="ghost" disabled={save.isPending} onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" loading={save.isPending}>
              Add stop reason
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
