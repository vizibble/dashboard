import type { JobCard } from '@vizibble/shared/job-cards';
import { useState } from 'react';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { RejectFields } from '@/app/pages/job-cards/components/reject-fields';
import { useJobCardMutations } from '@/app/pages/job-cards/shared/hooks/use-job-card-mutations';
import { useFetchDeviceContext } from '@/app/pages/job-cards/shared/hooks/use-job-card-queries';
import {
  formatCount,
  machineRejects,
  operatorsOf,
  rejectedTotal,
} from '@/app/pages/job-cards/shared/lib/job';
import { takesRejects } from '@/app/pages/job-cards/shared/lib/job-fields';
import { ConfirmDialog } from '@/app/shared/components/feedback/confirm-dialog';
import { DateTimeField } from '@/app/shared/components/forms/date-time-field';
import { toast } from '@/app/shared/hooks/use-toast';
import { getErrorMessage } from '@/app/shared/utils/api/error-message';

export function EndJobDialog({
  card,
  reasons,
  onClose,
}: {
  card: JobCard;
  reasons: string[];
  onClose: () => void;
}) {
  const { organisation } = useOrganisationContext();

  const { update, addReject } = useJobCardMutations(organisation.id);

  const { data: context } = useFetchDeviceContext(organisation.id, card.device_id);

  const rejects = takesRejects(context?.current ?? []);

  const [quantity, setQuantity] = useState('');

  const [reason, setReason] = useState('');

  const operators = operatorsOf(card);

  const [operator, setOperator] = useState(operators.at(-1) ?? '');

  const [endedAt, setEndedAt] = useState<string | null>(null);

  const [timeError, setTimeError] = useState<string | null>(null);

  const fail = (description: string) =>
    toast({ variant: 'destructive', title: "Couldn't end the job", description });

  const end = async () => {
    const at = endedAt ? new Date(endedAt) : new Date();

    if (at <= card.started_at || at.getTime() > Date.now()) {
      setTimeError('Pick a time after the job started and not in the future.');

      return;
    }
    try {
      if (Number(quantity) > 0) {
        await addReject.mutateAsync({
          id: card.id,
          values: {
            quantity: Number(quantity),
            reason: reason.trim() || null,
            operator: operators.length > 1 ? operator : null,
            at: at.toISOString(),
          },
        });
        // Not added twice if ending fails and is tried again.
        setQuantity('');
      }
      await update.mutateAsync({ id: card.id, values: { ended_at: at.toISOString() } });
      toast({ variant: 'success', title: 'Job ended' });
      onClose();
    } catch (cause) {
      fail(getErrorMessage(cause));
    }
  };

  return (
    <ConfirmDialog
      open
      onClose={onClose}
      onConfirm={() => void end()}
      title={`End job on ${card.device_name}`}
      description={
        rejects
          ? `Rejected so far: ${formatCount(rejectedTotal(card))}${machineRejects(card) > 0 ? '. The machine counted these; anything entered here says why.' : ''}`
          : ''
      }
      confirmLabel="End job"
      isPending={update.isPending || addReject.isPending}
    >
      {rejects && (
        <RejectFields
          operators={operators}
          operator={operator}
          onOperator={setOperator}
          quantity={quantity}
          reason={reason}
          reasons={reasons}
          onQuantity={setQuantity}
          onReason={setReason}
        />
      )}
      <DateTimeField
        id="end-time"
        label="End time, if not now"
        value={endedAt}
        onChange={(value) => {
          setEndedAt(value);
          setTimeError(null);
        }}
        error={timeError}
      />
    </ConfirmDialog>
  );
}
