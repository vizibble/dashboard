import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { HistoryDialog } from '@/app/pages/alerts/shared/components/alert-history-dialog';
import { useAlertDialogs } from '@/app/pages/alerts/shared/hooks/use-alert-actions';
import { useDeleteAlert } from '@/app/pages/alerts/shared/hooks/use-alert-mutations';
import type { AlertSummary } from '@/app/pages/alerts/shared/types';
import { ConfirmDialog } from '@/app/shared/components/feedback/confirm-dialog';
import { toast } from '@/app/shared/hooks/use-toast';
import { getErrorMessage } from '@/app/shared/utils/api/error-message';
import { useNavigate } from 'react-router-dom';

type DialogAlert = Pick<AlertSummary, 'id' | 'name'>;

/** Every dialog an alert can open. The URL says which one, for which alert. */
export function AlertDialogs({ alerts }: { alerts: DialogAlert[] }) {
  const { action, targetId, closeDialog } = useAlertDialogs();

  const alert = alerts.find((candidate) => candidate.id === targetId);

  return (
    <>
      <DeleteDialog alert={action === 'delete' ? alert : undefined} onClose={closeDialog} />
      <HistoryDialog alert={action === 'history' ? alert : undefined} onClose={closeDialog} />
    </>
  );
}

export function DeleteDialog({ alert, onClose }: { alert: DialogAlert | undefined; onClose: () => void }) {
  const { organisation } = useOrganisationContext();

  const navigate = useNavigate();

  const { mutateAsync: remove, isPending } = useDeleteAlert(organisation.id);

  const handleDelete = async () => {
    if (!alert) {
      return;
    }
    try {
      await remove(alert.id);
      onClose();
      toast({
        variant: 'success',
        title: 'Alert deleted',
        description: `"${alert.name}" won't notify anyone again.`,
      });
      void navigate('/alerts', { replace: true });
    } catch (cause) {
      toast({ variant: 'destructive', title: "Couldn't delete alert", description: getErrorMessage(cause) });
    }
  };

  return (
    <ConfirmDialog
      open={Boolean(alert)}
      onClose={onClose}
      onConfirm={() => void handleDelete()}
      title="Delete alert?"
      description={`"${alert?.name}" and its history will be deleted. Emails already sent are not affected.`}
      confirmLabel="Delete alert"
      destructive
      isPending={isPending}
    />
  );
}
