import type { JobCard } from '@vizibble/shared/job-cards';
import { useState } from 'react';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { useJobCardMutations } from '@/app/pages/job-cards/shared/hooks/use-job-card-mutations';
import { DateTimeField } from '@/app/shared/components/forms/date-time-field';
import { Button } from '@/app/shared/components/ui/button';
import { toast, toastError } from '@/app/shared/hooks/use-toast';

/** Corrects when a job started and ended. */
export function JobTimes({ card }: { card: JobCard }) {
  const { organisation } = useOrganisationContext();

  const { update } = useJobCardMutations(organisation.id);

  const savedStart = card.started_at.toISOString();

  const savedEnd = card.ended_at?.toISOString() ?? null;

  const [start, setStart] = useState<string | null>(savedStart);

  const [end, setEnd] = useState(savedEnd);

  const save = () =>
    update.mutate(
      {
        id: card.id,
        values: {
          started_at: start && start !== savedStart ? start : undefined,
          ended_at: end && end !== savedEnd ? end : undefined,
        },
      },
      {
        onSuccess: () => toast({ variant: 'success', title: 'Job times saved' }),
        onError: (cause) => toastError("Couldn't save the times", cause),
      },
    );

  return (
    <div className="grid gap-4">
      <DateTimeField id={`job-${card.id}-start`} label="Started" value={start} onChange={setStart} />
      {savedEnd && <DateTimeField id={`job-${card.id}-end`} label="Ended" value={end} onChange={setEnd} />}
      {(start !== savedStart || end !== savedEnd) && (
        <Button size="sm" className="justify-self-start" loading={update.isPending} onClick={save}>
          Save times
        </Button>
      )}
    </div>
  );
}
