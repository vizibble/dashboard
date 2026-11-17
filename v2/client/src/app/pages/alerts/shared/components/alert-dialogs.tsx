import { useNavigate } from 'react-router-dom';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { useAlertDialogs } from '@/app/pages/alerts/shared/hooks/use-alert-actions';
import { useDeleteAlert } from '@/app/pages/alerts/shared/hooks/use-alert-mutations';
import { useFetchAlertEvents } from '@/app/pages/alerts/shared/hooks/use-alert-queries';
import type { AlertEvent, AlertSummary } from '@/app/pages/alerts/shared/types';
import { ConfirmDialog } from '@/app/shared/components/confirm-dialog';
import { Indicator } from '@/app/shared/components/layout/page-header';
import { EmptyState } from '@/app/shared/components/states/empty-state';
import { ErrorState } from '@/app/shared/components/states/error-state';
import { LoadingState } from '@/app/shared/components/states/loading-state';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/app/shared/components/ui/dialog';
import { toast } from '@/app/shared/hooks/use-toast';
import { getErrorMessage } from '@/app/shared/utils/error-message';

type DialogAlert = Pick<AlertSummary, 'id' | 'name'>;

const timeFormat = new Intl.DateTimeFormat(undefined, {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

const valueFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });

function EventRow({ event }: { event: AlertEvent }) {
  const triggered = event.kind === 'triggered';

  return (
    <li className="flex flex-col gap-1 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-medium">{event.device_name}</span>
        <Indicator tone={triggered ? 'red' : 'green'}>{triggered ? 'Triggered' : 'Back to normal'}</Indicator>
      </div>
      <p className="text-muted-foreground text-xs">
        {timeFormat.format(event.occurred_at)}
        {event.value !== null && ` · Value ${valueFormat.format(event.value)}`}
        {event.threshold !== null && ` · Limit ${valueFormat.format(event.threshold)}`}
        {event.period_from &&
          event.period_to &&
          ` · ${timeFormat.format(event.period_from)} to ${timeFormat.format(event.period_to)}`}
        {event.notified_at ? ' · Emailed' : ''}
      </p>
    </li>
  );
}

function HistoryContent({ alertId }: { alertId: string }) {
  const { organisation } = useOrganisationContext();

  const {
    data: events = [],
    isPending,
    isError,
    isFetching,
    refetch,
  } = useFetchAlertEvents(organisation.id, alertId);

  if (isPending) {
    return <LoadingState label="Loading history" variant="inline" />;
  }

  if (isError) {
    return (
      <ErrorState
        title="Could not load history"
        message="Check your connection and try again."
        onRetry={() => void refetch()}
        isRetrying={isFetching}
      />
    );
  }

  if (events.length === 0) {
    return (
      <EmptyState
        title="Nothing has happened yet"
        description="Each time a device triggers or recovers, it appears here."
      />
    );
  }

  return (
    <ul className="divide-y">
      {events.map((event) => (
        <EventRow key={event.id} event={event} />
      ))}
    </ul>
  );
}

function HistoryDialog({ alert, onClose }: { alert: DialogAlert | undefined; onClose: () => void }) {
  return (
    <Dialog open={Boolean(alert)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Alert history</DialogTitle>
          <DialogDescription>
            The last 100 changes for &ldquo;{alert?.name}&rdquo;, newest first.
          </DialogDescription>
        </DialogHeader>
        <div className="max-h-[60vh] overflow-y-auto">{alert && <HistoryContent alertId={alert.id} />}</div>
      </DialogContent>
    </Dialog>
  );
}

function DeleteDialog({ alert, onClose }: { alert: DialogAlert | undefined; onClose: () => void }) {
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
      toast({ variant: 'destructive', title: 'Unable to delete alert', description: getErrorMessage(cause) });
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
