import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { useFetchReportRuns } from '@/app/pages/reports/shared/hooks/use-report-queries';
import { RUN_STATUS, RUN_TRIGGER_LABELS } from '@/app/pages/reports/shared/lib/labels';
import type { ReportRun, ReportSummary } from '@/app/pages/reports/shared/types';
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
import { formatDate } from '@/app/shared/utils/format-date';
import { pluralise } from '@/app/shared/utils/pluralise';

const timeFormat = new Intl.DateTimeFormat(undefined, {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

function periodText(run: ReportRun) {
  if (!run.period_from || !run.period_to) {
    return null;
  }
  // The period end is exclusive, so the last covered day is the millisecond before it.
  const last = new Date(run.period_to.getTime() - 1);

  const from = formatDate(run.period_from);

  const to = formatDate(last);

  return from === to ? from : `${from} – ${to}`;
}

function RunRow({ run }: { run: ReportRun }) {
  const status = RUN_STATUS[run.status];

  const period = periodText(run);

  return (
    <li className="flex flex-col gap-1 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-medium">{timeFormat.format(run.created_at)}</span>
        <Indicator tone={status.tone}>{status.label}</Indicator>
      </div>
      <p className="text-muted-foreground text-xs">
        {RUN_TRIGGER_LABELS[run.trigger]}
        {run.recipient_count > 0 && ` · ${pluralise(run.recipient_count, 'recipient')}`}
        {period && ` · Data for ${period}`}
      </p>
      {run.error && <p className="text-destructive text-xs">{run.error}</p>}
    </li>
  );
}

function HistoryContent({ reportId }: { reportId: string }) {
  const { organisation } = useOrganisationContext();

  const {
    data: runs = [],
    isPending,
    isError,
    isFetching,
    refetch,
  } = useFetchReportRuns(organisation.id, reportId);

  if (isPending) {
    return <LoadingState label="Loading delivery history" variant="inline" />;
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

  if (runs.length === 0) {
    return (
      <EmptyState
        title="Nothing sent yet"
        description="Sends appear here after a report goes out on schedule, is sent manually or is tested."
      />
    );
  }

  return (
    <ul className="divide-y">
      {runs.map((run) => (
        <RunRow key={run.id} run={run} />
      ))}
    </ul>
  );
}

export function RunHistoryDialog({
  report,
  onClose,
}: {
  report: Pick<ReportSummary, 'id' | 'name'> | undefined;
  onClose: () => void;
}) {
  return (
    <Dialog open={Boolean(report)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Delivery history</DialogTitle>
          <DialogDescription>
            The last 50 runs of &ldquo;{report?.name}&rdquo;, newest first.
          </DialogDescription>
        </DialogHeader>
        <div className="max-h-[60vh] overflow-y-auto">
          {report && <HistoryContent reportId={report.id} />}
        </div>
      </DialogContent>
    </Dialog>
  );
}
