import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { useFetchAlertEvents } from '@/app/pages/alerts/shared/hooks/use-alert-queries';
import type { AlertEvent, AlertSummary } from '@/app/pages/alerts/shared/types';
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
import { formatDateTime, formatDecimal } from '@/app/shared/utils/time/format-date';

type DialogAlert = Pick<AlertSummary, 'id' | 'name'>;

function EventRow({ event }: { event: AlertEvent }) {
  const triggered = event.kind === 'triggered';

  return (
    <li className="flex flex-col gap-1 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-medium">{event.device_name}</span>
        {event.text === null ? (
          <Indicator tone={triggered ? 'red' : 'green'}>
            {triggered ? 'Triggered' : 'Back to normal'}
          </Indicator>
        ) : (
          <Indicator tone="gray">Changed</Indicator>
        )}
      </div>
      <p className="text-muted-foreground text-xs">
        {formatDateTime(event.occurred_at)}
        {event.text !== null && ` · Now ${event.text}`}
        {event.value !== null && ` · Value ${formatDecimal(event.value)}`}
        {event.threshold !== null && ` · Limit ${formatDecimal(event.threshold)}`}
        {event.period_from &&
          event.period_to &&
          ` · ${formatDateTime(event.period_from)} to ${formatDateTime(event.period_to)}`}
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
        description="Each time an alert goes off or clears, it appears here."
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

export function HistoryDialog({ alert, onClose }: { alert: DialogAlert | undefined; onClose: () => void }) {
  return (
    <Dialog open={Boolean(alert)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Alert history</DialogTitle>
          <DialogDescription>
            The last 100 changes for &ldquo;{alert?.name}&rdquo;, newest first.
          </DialogDescription>
        </DialogHeader>
        <div className="max-h-[60dvh] overflow-y-auto">{alert && <HistoryContent alertId={alert.id} />}</div>
      </DialogContent>
    </Dialog>
  );
}
