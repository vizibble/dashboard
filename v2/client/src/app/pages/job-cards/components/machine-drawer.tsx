import { useState } from 'react';

import { type DetectedStop, Timeline } from '@/app/pages/activity/shared/components/timeline';
import { type Field, FieldDialog } from '@/app/pages/job-cards/components/field-dialog';
import { JobCount, JobFill } from '@/app/pages/job-cards/components/job-progress';
import { MachineStatus } from '@/app/pages/job-cards/components/machine-status';
import { formatCount } from '@/app/pages/job-cards/shared/lib/job';
import {
  inShopFloorOrder,
  isEntered,
  SPEED_KEYS,
  STARTS_NEW_JOB,
} from '@/app/pages/job-cards/shared/lib/job-fields';
import type { MachineAction, MachineNow } from '@/app/pages/job-cards/shared/lib/machine';
import { PageMenu } from '@/app/shared/components/layout/page-header';
import { Button } from '@/app/shared/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/app/shared/components/ui/dialog';
import { formatDateTime } from '@/app/shared/utils/time/format-date';

const ROW = 'flex min-h-12 w-full items-center justify-between gap-4 py-2 text-left';

/** Everything about one machine: today's running and stops, the job, its details and its buttons. */
export function MachineDrawer({
  name,
  machine,
  canEdit,
  onAction,
  onStop,
  onPause,
  onClose,
}: {
  name: string;
  machine: MachineNow;
  canEdit: boolean;
  onAction: (action: MachineAction) => void;
  onStop: (stop: DetectedStop) => void;
  onPause: () => void;
  onClose: () => void;
}) {
  const { job, activity, remaining, rejects, rejected, unexplained } = machine;

  const [editing, setEditing] = useState<Field>();

  // Rejects have their own row and speed comes with the item. Without a job there is nothing to
  // fill, only what the machine itself sent.
  const fields = inShopFloorOrder(
    machine.fields.filter(
      (field) => isEntered(field) && !SPEED_KEYS.includes(field.key) && (job || field.value !== null),
    ),
  );

  return (
    <>
      <Dialog open onOpenChange={(open) => !open && onClose()}>
        <DialogContent
          aria-describedby={undefined}
          // Nothing is typed in here, so a tap outside may close it.
          onInteractOutside={() => undefined}
          // The first control is a stop on the timeline; focusing it would pop its tooltip open.
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            (event.currentTarget as HTMLElement).focus();
          }}
          className="top-0 right-0 left-auto flex h-dvh max-h-dvh max-w-full translate-0 flex-col gap-0 overflow-hidden rounded-none border-y-0 border-r-0 p-0 outline-none sm:max-w-md sm:rounded-l-2xl"
        >
          <header className="flex flex-wrap items-center gap-2 border-b py-4 pr-14 pl-5">
            <DialogTitle className="min-w-0 truncate leading-snug">{name}</DialogTitle>
            <MachineStatus state={machine.state} stateFor={machine.stateFor} />
          </header>

          <div className="scrollbar-subtle grid min-h-0 flex-1 content-start gap-6 overflow-y-auto p-5">
            {activity?.has_rule && (
              <section className="grid gap-2">
                <h3 className="text-sm font-medium">Today</h3>
                <Timeline activity={activity} onStop={canEdit ? onStop : undefined} />
                {canEdit && unexplained && (
                  <Button variant="outline" className="h-11" onClick={() => onStop(unexplained)}>
                    Add stop reason
                  </Button>
                )}
              </section>
            )}

            {job ? (
              <section className="grid gap-2">
                <h3 className="text-sm font-medium">Job</h3>
                <div className="bg-muted relative overflow-hidden rounded-2xl p-4">
                  <JobFill machine={machine} />
                  <JobCount machine={machine} />
                </div>
                <p className="text-muted-foreground flex flex-wrap justify-between gap-2 text-sm">
                  <span>Started {formatDateTime(job.started_at)}</span>
                  {remaining !== null && <span>{formatCount(remaining)} left</span>}
                </p>
                {machine.forgotten && (
                  <p className="text-sm text-amber-700 dark:text-amber-400">Job open over a day</p>
                )}
              </section>
            ) : (
              <p className="text-muted-foreground">No job on this machine</p>
            )}

            <div className="divide-y empty:hidden">
              {fields.map((field) => {
                const content = (
                  <>
                    <span className="text-muted-foreground text-sm">{field.label}</span>
                    <span className="flex min-w-0 items-center gap-3">
                      <span
                        className={`truncate ${field.value === null ? 'text-muted-foreground' : 'font-medium'}`}
                      >
                        {typeof field.value === 'number'
                          ? formatCount(field.value)
                          : (field.value ?? 'Not set')}
                      </span>
                      {canEdit && job && <span className="text-accent-foreground text-sm">Change</span>}
                    </span>
                  </>
                );

                return canEdit && job ? (
                  <button
                    key={field.id}
                    type="button"
                    // A new item is a new job, so it goes through the job form.
                    onClick={() => (field.key === STARTS_NEW_JOB ? onAction('change') : setEditing(field))}
                    className={`${ROW} hover:bg-muted/50 focus-visible:ring-ring cursor-pointer rounded-sm focus-visible:ring-2 focus-visible:outline-none focus-visible:ring-inset`}
                  >
                    {content}
                  </button>
                ) : (
                  <div key={field.id} className={ROW}>
                    {content}
                  </div>
                );
              })}
              {job && rejects && (
                <div className={ROW}>
                  <span className="text-muted-foreground text-sm">Rejected</span>
                  <span className="font-medium tabular-nums">{formatCount(rejected)}</span>
                </div>
              )}
            </div>
          </div>

          {canEdit && (
            <footer className="flex flex-wrap items-center gap-2 border-t p-4">
              {job ? (
                <>
                  {rejects && (
                    <Button
                      variant="outline"
                      className="border-border h-14 flex-1 rounded-lg"
                      onClick={() => onAction('rejects')}
                    >
                      Add rejection
                    </Button>
                  )}
                  <Button className="h-14 flex-1 rounded-lg" onClick={() => onAction('end')}>
                    End job
                  </Button>
                  <PageMenu
                    label="More"
                    items={[
                      { label: 'Pause job', onSelect: onPause },
                      { label: 'Move to another machine', onSelect: () => onAction('move') },
                    ]}
                  />
                </>
              ) : (
                <Button className="h-14 w-full rounded-lg text-base" onClick={() => onAction('start')}>
                  Start job
                </Button>
              )}
            </footer>
          )}
        </DialogContent>
      </Dialog>
      {/* Outside the drawer, whose close button asks first once something was typed inside it. */}
      {editing && job && <FieldDialog jobId={job.id} field={editing} onClose={() => setEditing(undefined)} />}
    </>
  );
}
