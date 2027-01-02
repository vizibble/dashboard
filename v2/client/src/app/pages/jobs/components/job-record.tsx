import { TrashIcon } from '@phosphor-icons/react';
import type { JobRun } from '@vizibble/shared/jobs';
import { useState } from 'react';

import { useOrganisationContext } from '@/app/pages/(organisation)/context';
import { RejectDialog } from '@/app/pages/jobs/components/reject-dialog';
import { useJobMutations } from '@/app/pages/jobs/shared/hooks/use-job-mutations';
import { formatCount, rejectedTotal } from '@/app/pages/jobs/shared/lib/job';
import { Button } from '@/app/shared/components/ui/button';
import { toast, toastError } from '@/app/shared/hooks/use-toast';
import { formatDateTime } from '@/app/shared/utils/time/format-date';

const SUMMARY = 'flex min-h-11 cursor-pointer items-center justify-between gap-3 text-sm font-medium';

/** What was recorded on a run: its rejections, and who changed what. */
export function JobRecord({
  run,
  canEdit,
  takesRejects,
}: {
  run: JobRun;
  canEdit: boolean;
  /** The device's template asks for rejects. */
  takesRejects: boolean;
}) {
  const { organisation } = useOrganisationContext();

  const { removeReject } = useJobMutations(organisation.id);

  const [adding, setAdding] = useState(false);

  const changes = run.changes.filter((change) => change.value !== null);

  return (
    <div className="divide-y border-y empty:hidden">
      {(takesRejects || run.rejects.length > 0) && (
        <details>
          <summary className={SUMMARY}>
            Rejections <span className="tabular-nums">{formatCount(rejectedTotal(run))}</span>
          </summary>
          <ul className="divide-y pb-2 text-sm">
            {run.rejects.map((entry) => (
              <li key={entry.id} className="flex items-center justify-between gap-3 py-1.5">
                <span>
                  {[formatCount(entry.quantity), ...entry.values.map(({ value }) => value), entry.operator]
                    .filter(Boolean)
                    .join(', ')}
                  <span className="text-muted-foreground block text-xs">
                    {formatDateTime(entry.at)}
                    {entry.by ? ` by ${entry.by}` : ''}
                  </span>
                </span>
                {canEdit && (
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label={`Delete ${entry.quantity} rejected`}
                    disabled={removeReject.isPending}
                    onClick={() =>
                      removeReject.mutate(
                        { runId: run.id, rejectId: entry.id },
                        {
                          onSuccess: () => toast({ variant: 'success', title: 'Entry deleted' }),
                          onError: (cause) => toastError("Couldn't delete the entry", cause),
                        },
                      )
                    }
                  >
                    <TrashIcon aria-hidden="true" />
                  </Button>
                )}
              </li>
            ))}
          </ul>
          {canEdit && (
            <Button size="sm" variant="outline" className="mb-3" onClick={() => setAdding(true)}>
              Add rejection
            </Button>
          )}
        </details>
      )}
      {changes.length > 0 && (
        <details>
          <summary className={SUMMARY}>Changes</summary>
          <ul className="divide-y pb-2 text-sm">
            {changes.map((change) => (
              <li key={`${change.key}-${change.at.getTime()}`} className="flex justify-between gap-3 py-1.5">
                <span>
                  {change.label}: {change.value}
                </span>
                <span className="text-muted-foreground text-right text-xs">
                  {change.by ?? 'Device'}
                  <span className="block">{formatDateTime(change.at)}</span>
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}
      {adding && (
        // React passes its submit on to the job form around this, which must not save too.
        <div className="contents" onSubmit={(event) => event.stopPropagation()}>
          <RejectDialog run={run} onClose={() => setAdding(false)} />
        </div>
      )}
    </div>
  );
}
